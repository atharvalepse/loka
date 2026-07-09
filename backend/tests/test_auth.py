"""Auth tests: password hashing, signed tokens, register/login, and the
feature-flagged politician scope guard."""

from __future__ import annotations

import time

import pytest
from app.api.auth_users import enforce_politician_scope, login, me, register
from app.core.auth import create_token, decode_token, hash_password, verify_password
from app.models.app_user import AppUser
from app.schemas.auth import LoginIn, RegisterIn
from fastapi import HTTPException
from sqlalchemy.orm import Session


# ── unit: hashing + tokens (no DB) ───────────────────────────────────────────
def test_password_hash_roundtrip() -> None:
    h = hash_password("correct horse battery staple")
    assert h != "correct horse battery staple"
    assert verify_password("correct horse battery staple", h)
    assert not verify_password("wrong password", h)


def test_password_hash_is_salted() -> None:
    assert hash_password("same") != hash_password("same")


def test_token_roundtrip_and_tamper() -> None:
    from app.config import Settings

    s = Settings(jwt_secret="signing-key-123")
    tok = create_token(7, role="admin", politician_id=None, settings=s)
    payload = decode_token(tok, settings=s)
    assert payload is not None
    assert payload["sub"] == 7 and payload["role"] == "admin"
    # Tampered signature rejected.
    assert decode_token(tok + "x", settings=s) is None
    # Wrong key rejected.
    assert decode_token(tok, settings=Settings(jwt_secret="other-key")) is None


def test_token_expiry() -> None:
    from app.config import Settings

    s = Settings(jwt_secret="k", jwt_expiry_minutes=0)
    tok = create_token(1, role="viewer", politician_id=1, settings=s)
    time.sleep(1.1)
    assert decode_token(tok, settings=s) is None


# ── integration: endpoints + scope (DB) ──────────────────────────────────────
def test_register_bootstrap_admin_then_login(db_session: Session) -> None:
    from app.config import Settings

    settings = Settings(auth_enabled=True, jwt_secret="k")
    out = register(
        RegisterIn(email="boss@example.com", password="supersecret1", role="viewer"),
        db=db_session,
        actor=None,
        settings=settings,
    )
    # First user is forced to admin regardless of requested role.
    assert out.role == "admin"

    from starlette.requests import Request

    req = Request(scope={"type": "http", "headers": [], "client": ("testclient", 0)})
    token = login(LoginIn(email="boss@example.com", password="supersecret1"), req, db=db_session)
    assert token.access_token and token.role == "admin"

    # A session row was recorded for the device list.
    from app.models.user_session import UserSession
    from sqlalchemy import select

    assert db_session.execute(select(UserSession)).scalars().first() is not None

    # Wrong password rejected.
    with pytest.raises(HTTPException) as exc:
        login(LoginIn(email="boss@example.com", password="nope"), req, db=db_session)
    assert exc.value.status_code == 401


def test_non_admin_cannot_register_when_enabled(db_session: Session) -> None:
    from app.config import Settings

    settings = Settings(auth_enabled=True, jwt_secret="k")
    register(  # bootstrap admin
        RegisterIn(email="admin@example.com", password="supersecret1"),
        db=db_session,
        actor=None,
        settings=settings,
    )
    viewer = AppUser(
        email="v@example.com", hashed_password=hash_password("x"), role="viewer", politician_id=None
    )
    db_session.add(viewer)
    db_session.commit()
    with pytest.raises(HTTPException) as exc:
        register(
            RegisterIn(email="new@example.com", password="supersecret1"),
            db=db_session,
            actor=viewer,
            settings=settings,
        )
    assert exc.value.status_code == 403


def test_scope_guard_noop_when_disabled() -> None:
    from app.config import Settings
    from starlette.requests import Request

    req = Request({"type": "http", "path_params": {"politician_id": "5"}})
    # auth disabled -> returns without raising even with no user.
    enforce_politician_scope(req, user=None, settings=Settings(auth_enabled=False))


def test_scope_guard_enforces_access() -> None:
    from app.config import Settings
    from starlette.requests import Request

    settings = Settings(auth_enabled=True, jwt_secret="k")
    scoped = AppUser(
        id=1,
        email="s@example.com",
        hashed_password="x",
        role="strategist",
        politician_id=9,
        is_active=True,
    )
    # No user -> 401.
    req = Request({"type": "http", "path_params": {"politician_id": "9"}})
    with pytest.raises(HTTPException) as exc:
        enforce_politician_scope(req, user=None, settings=settings)
    assert exc.value.status_code == 401
    # Allowed politician -> ok.
    enforce_politician_scope(req, user=scoped, settings=settings)
    # Forbidden politician -> 403.
    req2 = Request({"type": "http", "path_params": {"politician_id": "10"}})
    with pytest.raises(HTTPException) as exc2:
        enforce_politician_scope(req2, user=scoped, settings=settings)
    assert exc2.value.status_code == 403


def test_me_requires_auth() -> None:
    with pytest.raises(HTTPException) as exc:
        me(user=None)
    assert exc.value.status_code == 401
