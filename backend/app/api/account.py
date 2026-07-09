"""Account & workspace API: profile, security, sessions, API keys, team,
preferences, billing and the audit trail.

Demo behaviour: when ``auth_enabled`` is false there is no bearer token, so
every endpoint operates on the workspace's demo owner (a real ``app_users``
row, created on first use). Flipping auth on scopes everything to the caller.
"""

from __future__ import annotations

import hashlib
import secrets
from datetime import timedelta

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.auth_users import get_current_user
from app.core import totp
from app.core.auth import hash_password, verify_password
from app.core.logging import get_logger
from app.core.timezone import now_ist
from app.database import get_db
from app.models.api_key import ApiKey
from app.models.app_user import VALID_ROLES, AppUser
from app.models.audit_log import AuditLog
from app.models.mention import Mention
from app.models.user_session import UserSession
from app.schemas.account import (
    ApiKeyCreatedOut,
    ApiKeyCreateIn,
    ApiKeyOut,
    AuditLogOut,
    AvatarIn,
    BillingOut,
    PasswordChangeIn,
    PlanChangeIn,
    PlanOut,
    PreferencesIn,
    PreferencesOut,
    ProfileOut,
    ProfileUpdateIn,
    SessionOut,
    TeamInviteIn,
    TeamInviteOut,
    TeamMemberOut,
    TeamUpdateIn,
    TwoFactorCodeIn,
    TwoFactorSetupOut,
)
from app.services import audit
from app.services.assets import UploadError, save_base64

log = get_logger("api.account")
router = APIRouter(prefix="/api/account", tags=["account"])

DEMO_EMAIL = "demo@loka.app"

# Demo tier model. A payment provider (Stripe/Razorpay) slots into app.clients
# later; plan definitions live here so the UI is honest about limits today.
PLANS: list[dict] = [
    {
        "key": "free",
        "name": "Free",
        "price_inr": 0,
        "mention_limit": 5_000,
        "seats": 2,
        "features": ["Sentiment pulse", "1 connected account", "Daily brief"],
    },
    {
        "key": "pro",
        "name": "Pro",
        "price_inr": 14_999,
        "mention_limit": 100_000,
        "seats": 10,
        "features": [
            "All 9 listening platforms",
            "War Room AI strategist",
            "Campaigns + automations",
            "Approval workflows",
        ],
    },
    {
        "key": "enterprise",
        "name": "Enterprise",
        "price_inr": 49_999,
        "mention_limit": 1_000_000,
        "seats": 50,
        "features": ["Unlimited workspaces", "Priority ingestion", "SSO + audit exports"],
    },
]
_PLAN_KEYS = {p["key"] for p in PLANS}


# ── Resolve the acting user (auth on) or the demo owner (auth off) ──────────
def acting_user(
    user: AppUser | None = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AppUser:
    if user is not None:
        return user
    demo = db.execute(select(AppUser).where(AppUser.email == DEMO_EMAIL)).scalar_one_or_none()
    if demo is None:
        demo = AppUser(
            email=DEMO_EMAIL,
            hashed_password=hash_password(secrets.token_urlsafe(24)),
            role="admin",
            full_name="Demo Strategist",
            username="demo",
            company="LOKA Workspace",
            socials={},
            prefs={},
        )
        db.add(demo)
        db.commit()
        db.refresh(demo)
    return demo


def _profile_out(u: AppUser) -> ProfileOut:
    return ProfileOut(
        id=u.id,
        email=u.email,
        role=u.role,
        plan=u.plan,
        full_name=u.full_name,
        username=u.username,
        bio=u.bio,
        company=u.company,
        website=u.website,
        phone=u.phone,
        avatar_url=u.avatar_url,
        socials=dict(u.socials or {}),
        two_factor_enabled=bool(u.totp_secret),
        created_at=u.created_at,
    )


# ── Profile ──────────────────────────────────────────────────────────────────
@router.get("/profile", response_model=ProfileOut)
def get_profile(user: AppUser = Depends(acting_user)) -> ProfileOut:
    return _profile_out(user)


@router.put("/profile", response_model=ProfileOut)
def update_profile(
    body: ProfileUpdateIn,
    request: Request,
    user: AppUser = Depends(acting_user),
    db: Session = Depends(get_db),
) -> ProfileOut:
    if body.username:
        clash = db.execute(
            select(AppUser).where(AppUser.username == body.username, AppUser.id != user.id)
        ).scalar_one_or_none()
        if clash is not None:
            raise HTTPException(status_code=409, detail="That username is taken.")
    for field in ("full_name", "username", "bio", "company", "website", "phone"):
        value = getattr(body, field)
        if value is not None:
            setattr(user, field, value.strip() or None)
    if body.socials is not None:
        user.socials = {k: v.strip() for k, v in body.socials.items() if v.strip()}
    audit.record(
        db,
        action="profile.update",
        entity="app_user",
        entity_id=user.id,
        user=user,
        request=request,
    )
    db.commit()
    db.refresh(user)
    return _profile_out(user)


@router.post("/avatar", response_model=ProfileOut)
def upload_avatar(
    body: AvatarIn,
    request: Request,
    user: AppUser = Depends(acting_user),
    db: Session = Depends(get_db),
) -> ProfileOut:
    try:
        url, _mime, _size = save_base64(body.data_b64)
    except UploadError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    user.avatar_url = url
    audit.record(
        db,
        action="profile.avatar",
        entity="app_user",
        entity_id=user.id,
        user=user,
        request=request,
    )
    db.commit()
    db.refresh(user)
    return _profile_out(user)


# ── Password + 2FA ───────────────────────────────────────────────────────────
@router.put("/password")
def change_password(
    body: PasswordChangeIn,
    request: Request,
    user: AppUser = Depends(acting_user),
    db: Session = Depends(get_db),
) -> dict[str, bool]:
    # The demo owner has a random password; allow setting one without the old.
    if user.email != DEMO_EMAIL and not verify_password(
        body.current_password, user.hashed_password
    ):
        raise HTTPException(status_code=403, detail="Current password is incorrect.")
    user.hashed_password = hash_password(body.new_password)
    audit.record(
        db,
        action="security.password_change",
        entity="app_user",
        entity_id=user.id,
        user=user,
        request=request,
    )
    db.commit()
    return {"changed": True}


@router.post("/2fa/setup", response_model=TwoFactorSetupOut)
def setup_2fa(
    user: AppUser = Depends(acting_user), db: Session = Depends(get_db)
) -> TwoFactorSetupOut:
    if user.totp_secret:
        raise HTTPException(status_code=409, detail="Two-factor auth is already enabled.")
    secret = totp.generate_secret()
    prefs = dict(user.prefs or {})
    prefs["totp_pending"] = secret
    user.prefs = prefs
    db.commit()
    return TwoFactorSetupOut(
        secret=secret, otpauth_uri=totp.provisioning_uri(secret, account=user.email)
    )


@router.post("/2fa/verify")
def verify_2fa(
    body: TwoFactorCodeIn,
    request: Request,
    user: AppUser = Depends(acting_user),
    db: Session = Depends(get_db),
) -> dict[str, bool]:
    pending = (user.prefs or {}).get("totp_pending")
    if not pending:
        raise HTTPException(status_code=409, detail="Run 2FA setup first.")
    if not totp.verify_code(pending, body.code):
        raise HTTPException(status_code=422, detail="That code didn't match. Try again.")
    user.totp_secret = pending
    prefs = dict(user.prefs or {})
    prefs.pop("totp_pending", None)
    user.prefs = prefs
    audit.record(
        db,
        action="security.2fa_enabled",
        entity="app_user",
        entity_id=user.id,
        user=user,
        request=request,
    )
    db.commit()
    return {"enabled": True}


@router.delete("/2fa")
def disable_2fa(
    body: TwoFactorCodeIn,
    request: Request,
    user: AppUser = Depends(acting_user),
    db: Session = Depends(get_db),
) -> dict[str, bool]:
    if not user.totp_secret:
        raise HTTPException(status_code=409, detail="Two-factor auth is not enabled.")
    if not totp.verify_code(user.totp_secret, body.code):
        raise HTTPException(status_code=422, detail="That code didn't match.")
    user.totp_secret = None
    audit.record(
        db,
        action="security.2fa_disabled",
        entity="app_user",
        entity_id=user.id,
        user=user,
        request=request,
    )
    db.commit()
    return {"enabled": False}


# ── Sessions / devices ───────────────────────────────────────────────────────
@router.get("/sessions", response_model=list[SessionOut])
def list_sessions(
    authorization: str | None = Header(default=None),
    user: AppUser = Depends(acting_user),
    db: Session = Depends(get_db),
) -> list[SessionOut]:
    current_hash = (
        hashlib.sha256(authorization.split(" ", 1)[1].encode()).hexdigest()
        if authorization and " " in authorization
        else ""
    )
    rows = list(
        db.execute(
            select(UserSession)
            .where(UserSession.user_id == user.id, UserSession.revoked.is_(False))
            .order_by(UserSession.last_seen_at.desc())
        )
        .scalars()
        .all()
    )
    return [
        SessionOut(
            id=s.id,
            user_agent=s.user_agent,
            ip=s.ip,
            current=s.token_hash == current_hash,
            created_at=s.created_at,
            last_seen_at=s.last_seen_at,
        )
        for s in rows
    ]


@router.delete("/sessions/{session_id}")
def revoke_session(
    session_id: int,
    request: Request,
    user: AppUser = Depends(acting_user),
    db: Session = Depends(get_db),
) -> dict[str, bool]:
    s = db.get(UserSession, session_id)
    if s is None or s.user_id != user.id:
        raise HTTPException(status_code=404, detail="Session not found.")
    s.revoked = True
    audit.record(
        db,
        action="security.session_revoked",
        entity="user_session",
        entity_id=s.id,
        user=user,
        request=request,
    )
    db.commit()
    return {"revoked": True}


# ── API keys ─────────────────────────────────────────────────────────────────
@router.get("/api-keys", response_model=list[ApiKeyOut])
def list_api_keys(
    user: AppUser = Depends(acting_user), db: Session = Depends(get_db)
) -> list[ApiKey]:
    return list(
        db.execute(
            select(ApiKey).where(ApiKey.user_id == user.id).order_by(ApiKey.created_at.desc())
        )
        .scalars()
        .all()
    )


@router.post("/api-keys", response_model=ApiKeyCreatedOut, status_code=201)
def create_api_key(
    body: ApiKeyCreateIn,
    request: Request,
    user: AppUser = Depends(acting_user),
    db: Session = Depends(get_db),
) -> ApiKeyCreatedOut:
    plaintext = f"lk_{secrets.token_urlsafe(32)}"
    row = ApiKey(
        user_id=user.id,
        name=body.name.strip(),
        prefix=plaintext[:11],
        key_hash=hashlib.sha256(plaintext.encode()).hexdigest(),
    )
    db.add(row)
    audit.record(
        db, action="api_key.create", entity="api_key", detail=body.name, user=user, request=request
    )
    db.commit()
    db.refresh(row)
    return ApiKeyCreatedOut(
        id=row.id,
        name=row.name,
        prefix=row.prefix,
        revoked=row.revoked,
        last_used_at=row.last_used_at,
        created_at=row.created_at,
        key=plaintext,
    )


@router.delete("/api-keys/{key_id}")
def revoke_api_key(
    key_id: int,
    request: Request,
    user: AppUser = Depends(acting_user),
    db: Session = Depends(get_db),
) -> dict[str, bool]:
    row = db.get(ApiKey, key_id)
    if row is None or row.user_id != user.id:
        raise HTTPException(status_code=404, detail="API key not found.")
    row.revoked = True
    audit.record(
        db, action="api_key.revoke", entity="api_key", entity_id=row.id, user=user, request=request
    )
    db.commit()
    return {"revoked": True}


# ── Team ─────────────────────────────────────────────────────────────────────
def _require_admin(user: AppUser) -> None:
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Only an admin can manage the team.")


@router.get("/team", response_model=list[TeamMemberOut])
def list_team(user: AppUser = Depends(acting_user), db: Session = Depends(get_db)) -> list[AppUser]:
    return list(db.execute(select(AppUser).order_by(AppUser.created_at)).scalars().all())


@router.post("/team", response_model=TeamInviteOut, status_code=201)
def invite_member(
    body: TeamInviteIn,
    request: Request,
    user: AppUser = Depends(acting_user),
    db: Session = Depends(get_db),
) -> TeamInviteOut:
    _require_admin(user)
    if "@" not in body.email:
        raise HTTPException(status_code=422, detail="A valid email is required.")
    role = body.role if body.role in VALID_ROLES else "strategist"
    if db.execute(select(AppUser).where(AppUser.email == body.email.lower())).scalar_one_or_none():
        raise HTTPException(status_code=409, detail="That email is already on the team.")
    temp_password = secrets.token_urlsafe(10)
    member = AppUser(
        email=body.email.lower(),
        hashed_password=hash_password(temp_password),
        role=role,
        politician_id=user.politician_id,
        socials={},
        prefs={},
    )
    db.add(member)
    audit.record(
        db, action="team.invite", entity="app_user", detail=body.email, user=user, request=request
    )
    db.commit()
    db.refresh(member)
    return TeamInviteOut(
        id=member.id,
        email=member.email,
        full_name=member.full_name,
        role=member.role,
        is_active=member.is_active,
        created_at=member.created_at,
        temp_password=temp_password,
    )


@router.put("/team/{member_id}", response_model=TeamMemberOut)
def update_member(
    member_id: int,
    body: TeamUpdateIn,
    request: Request,
    user: AppUser = Depends(acting_user),
    db: Session = Depends(get_db),
) -> AppUser:
    _require_admin(user)
    member = db.get(AppUser, member_id)
    if member is None:
        raise HTTPException(status_code=404, detail="Member not found.")
    if member.id == user.id and body.is_active is False:
        raise HTTPException(status_code=422, detail="You can't deactivate yourself.")
    if body.role is not None:
        if body.role not in VALID_ROLES:
            raise HTTPException(status_code=422, detail="Unknown role.")
        member.role = body.role
    if body.is_active is not None:
        member.is_active = body.is_active
    audit.record(
        db, action="team.update", entity="app_user", entity_id=member.id, user=user, request=request
    )
    db.commit()
    db.refresh(member)
    return member


# ── Preferences ──────────────────────────────────────────────────────────────
_DEFAULT_NOTIFICATIONS = {
    "crisis_alerts": True,
    "approvals": True,
    "publishing": True,
    "weekly_report": True,
    "product_updates": False,
}
_DEFAULT_PRIVACY = {"share_analytics": False, "public_profile": False}


@router.get("/preferences", response_model=PreferencesOut)
def get_preferences(user: AppUser = Depends(acting_user)) -> PreferencesOut:
    prefs = user.prefs or {}
    return PreferencesOut(
        notifications={**_DEFAULT_NOTIFICATIONS, **prefs.get("notifications", {})},
        privacy={**_DEFAULT_PRIVACY, **prefs.get("privacy", {})},
    )


@router.put("/preferences", response_model=PreferencesOut)
def update_preferences(
    body: PreferencesIn,
    user: AppUser = Depends(acting_user),
    db: Session = Depends(get_db),
) -> PreferencesOut:
    prefs = dict(user.prefs or {})
    if body.notifications is not None:
        prefs["notifications"] = {**prefs.get("notifications", {}), **body.notifications}
    if body.privacy is not None:
        prefs["privacy"] = {**prefs.get("privacy", {}), **body.privacy}
    user.prefs = prefs
    db.commit()
    return get_preferences(user)


# ── Billing ──────────────────────────────────────────────────────────────────
@router.get("/billing", response_model=BillingOut)
def billing(user: AppUser = Depends(acting_user), db: Session = Depends(get_db)) -> BillingOut:
    since = now_ist() - timedelta(days=30)
    usage = int(
        db.execute(select(func.count(Mention.id)).where(Mention.ingested_at >= since)).scalar_one()
    )
    seats = int(
        db.execute(select(func.count(AppUser.id)).where(AppUser.is_active.is_(True))).scalar_one()
    )
    return BillingOut(
        plan=user.plan,
        plans=[PlanOut(**p) for p in PLANS],
        usage_mentions_30d=usage,
        seats_used=seats,
        payment_provider="none",
    )


@router.put("/billing/plan", response_model=BillingOut)
def change_plan(
    body: PlanChangeIn,
    request: Request,
    user: AppUser = Depends(acting_user),
    db: Session = Depends(get_db),
) -> BillingOut:
    _require_admin(user)
    if body.plan not in _PLAN_KEYS:
        raise HTTPException(status_code=422, detail="Unknown plan.")
    user.plan = body.plan
    audit.record(db, action="billing.plan_change", detail=body.plan, user=user, request=request)
    db.commit()
    return billing(user, db)


# ── Audit trail ──────────────────────────────────────────────────────────────
@router.get("/audit", response_model=list[AuditLogOut])
def audit_trail(
    limit: int = 50,
    user: AppUser = Depends(acting_user),
    db: Session = Depends(get_db),
) -> list[AuditLog]:
    _require_admin(user)
    return list(
        db.execute(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(min(limit, 200)))
        .scalars()
        .all()
    )
