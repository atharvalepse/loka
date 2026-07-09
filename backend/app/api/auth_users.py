"""User authentication API + reusable auth dependencies.

Feature-flagged by ``settings.auth_enabled``:

* When **disabled** (default), ``enforce_politician_scope`` is a no-op so the
  zero-login demo keeps working and every existing route behaves as before.
* When **enabled**, dashboard/content routes require a valid bearer token and the
  caller is scoped to the politician(s) they're permitted to access.

Bootstrap rule: if there are zero users yet, the first ``/register`` call is
allowed unauthenticated and becomes an admin. After that, only an admin may
create users (so the endpoint can't be abused to self-provision access).
"""

from __future__ import annotations

import hashlib

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.core import totp
from app.core.auth import create_token, decode_token, hash_password, verify_password
from app.core.logging import get_logger
from app.database import get_db
from app.models.app_user import VALID_ROLES, AppUser
from app.models.user_session import UserSession
from app.schemas.auth import LoginIn, RegisterIn, TokenOut, UserOut

log = get_logger("api.auth")
router = APIRouter(prefix="/api/auth", tags=["auth"])


# ── Helpers ──────────────────────────────────────────────────────────────────
def _bearer_token(authorization: str | None) -> str | None:
    if not authorization:
        return None
    parts = authorization.split(" ", 1)
    if len(parts) == 2 and parts[0].lower() == "bearer":
        return parts[1].strip()
    return None


def _user_count(db: Session) -> int:
    return int(db.execute(select(func.count(AppUser.id))).scalar_one())


# ── Dependencies ─────────────────────────────────────────────────────────────
def get_current_user(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AppUser | None:
    """Resolve the bearer token to a user, or ``None`` when no/invalid token.

    Returns ``None`` (rather than raising) when auth is disabled so it can be
    used as an optional dependency everywhere.
    """
    if not settings.auth_enabled:
        return None
    token = _bearer_token(authorization)
    if not token:
        return None
    payload = decode_token(token, settings=settings)
    if not payload:
        return None
    user = db.get(AppUser, int(payload.get("sub", 0)))
    if user is None or not user.is_active:
        return None
    return user


def require_user(
    user: AppUser | None = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> AppUser | None:
    """Require a valid user when auth is enabled; pass through when disabled."""
    if not settings.auth_enabled:
        return None
    if user is None:
        raise HTTPException(status_code=401, detail="Authentication required.")
    return user


def enforce_politician_scope(
    request: Request,
    user: AppUser | None = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> None:
    """Router-level guard: require a token AND access to the path's politician.

    No-op when ``auth_enabled`` is false. Reads ``politician_id`` from the matched
    path params; routes without that param only require a valid user.
    """
    if not settings.auth_enabled:
        return
    if user is None:
        raise HTTPException(status_code=401, detail="Authentication required.")
    raw_pid = request.path_params.get("politician_id")
    if raw_pid is None:
        return
    try:
        pid = int(raw_pid)
    except (TypeError, ValueError):
        return
    if not user.can_access(pid):
        raise HTTPException(status_code=403, detail="Not authorized for this politician.")


# ── Endpoints ────────────────────────────────────────────────────────────────
@router.get("/config")
def auth_config(
    db: Session = Depends(get_db), settings: Settings = Depends(get_settings)
) -> dict[str, bool]:
    """Public probe the frontend uses to decide whether to show login.

    ``bootstrap_open`` is true while no users exist (first register = admin).
    """
    return {"auth_enabled": settings.auth_enabled, "bootstrap_open": _user_count(db) == 0}


@router.post("/register", response_model=UserOut, status_code=201)
def register(
    body: RegisterIn,
    db: Session = Depends(get_db),
    actor: AppUser | None = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> AppUser:
    """Create a user. First-ever user becomes admin (bootstrap); afterwards only
    an admin may create users."""
    if "@" not in body.email:
        raise HTTPException(status_code=422, detail="A valid email is required.")
    role = body.role if body.role in VALID_ROLES else "strategist"

    is_bootstrap = _user_count(db) == 0
    if not is_bootstrap and settings.auth_enabled:
        if actor is None or actor.role != "admin":
            raise HTTPException(status_code=403, detail="Only an admin may create users.")
    if is_bootstrap:
        role = "admin"  # first account owns the instance

    existing = db.execute(
        select(AppUser).where(AppUser.email == body.email.lower())
    ).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(status_code=409, detail="Email already registered.")

    user = AppUser(
        email=body.email.lower(),
        hashed_password=hash_password(body.password),
        role=role,
        politician_id=None if role == "admin" else body.politician_id,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    log.info("user_registered", user_id=user.id, role=user.role)
    return user


@router.post("/login", response_model=TokenOut)
def login(body: LoginIn, request: Request, db: Session = Depends(get_db)) -> TokenOut:
    """Exchange email + password for a signed bearer token.

    Every successful login records a ``user_sessions`` row (device list on the
    Account page). If the user has TOTP 2FA enabled, ``totp_code`` is required.
    """
    user = db.execute(
        select(AppUser).where(AppUser.email == body.email.lower())
    ).scalar_one_or_none()
    ok = (
        user is not None and user.is_active and verify_password(body.password, user.hashed_password)
    )
    if not ok or user is None:
        # Same message + path for missing user and bad password (no user enumeration).
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    if user.totp_secret:
        if not body.totp_code or not totp.verify_code(user.totp_secret, body.totp_code):
            raise HTTPException(status_code=401, detail="A valid 2FA code is required.")
    token = create_token(user.id, role=user.role, politician_id=user.politician_id)
    db.add(
        UserSession(
            user_id=user.id,
            token_hash=hashlib.sha256(token.encode()).hexdigest(),
            user_agent=(request.headers.get("user-agent") or "")[:300] or None,
            ip=request.client.host if request.client else None,
        )
    )
    db.commit()
    return TokenOut(
        access_token=token, user_id=user.id, role=user.role, politician_id=user.politician_id
    )


@router.get("/me", response_model=UserOut)
def me(user: AppUser | None = Depends(get_current_user)) -> AppUser:
    """Return the authenticated user (401 if no valid token / auth disabled)."""
    if user is None:
        raise HTTPException(status_code=401, detail="Not authenticated.")
    return user
