"""Authentication helpers — password hashing + signed session tokens.

Deliberately stdlib-only (no new dependencies):

* Passwords use PBKDF2-HMAC-SHA256 with a per-password random salt.
* Session tokens are compact JWS-style strings: ``base64url(header).base64url(payload).
  base64url(hmac_sha256(...))`` signed with the configured key. Verified in
  constant time; expiry enforced on decode.

Secrets never appear in logs (rule 5). The signing key comes from ``JWT_SECRET``
(falling back to ``FERNET_KEY`` so demo flips work without extra config).
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time
from typing import Any

from app.config import Settings, get_settings

_PBKDF2_ROUNDS = 240_000
_ALG = "sha256"


# ── Password hashing ─────────────────────────────────────────────────────────
def hash_password(password: str) -> str:
    """Return a ``pbkdf2_sha256$rounds$salt$hash`` string safe to store."""
    salt = secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac(_ALG, password.encode(), salt, _PBKDF2_ROUNDS)
    return f"pbkdf2_{_ALG}${_PBKDF2_ROUNDS}${_b64e(salt)}${_b64e(dk)}"


def verify_password(password: str, stored: str) -> bool:
    """Constant-time verify a password against a :func:`hash_password` string."""
    try:
        scheme, rounds_s, salt_b64, hash_b64 = stored.split("$")
        if scheme != f"pbkdf2_{_ALG}":
            return False
        rounds = int(rounds_s)
        salt = _b64d(salt_b64)
        expected = _b64d(hash_b64)
    except (ValueError, TypeError):
        return False
    dk = hashlib.pbkdf2_hmac(_ALG, password.encode(), salt, rounds)
    return hmac.compare_digest(dk, expected)


# ── Signed session tokens ────────────────────────────────────────────────────
def _signing_key(settings: Settings) -> bytes:
    key = settings.jwt_secret.get_secret_value() or settings.fernet_key.get_secret_value()
    if not key:
        raise RuntimeError("JWT_SECRET (or FERNET_KEY) must be set to issue auth tokens.")
    return key.encode()


def create_token(
    user_id: int, *, role: str, politician_id: int | None, settings: Settings | None = None
) -> str:
    """Issue a signed session token for a user. Expiry from ``jwt_expiry_minutes``."""
    settings = settings or get_settings()
    now = int(time.time())
    payload = {
        "sub": user_id,
        "role": role,
        "pid": politician_id,
        "iat": now,
        "exp": now + settings.jwt_expiry_minutes * 60,
    }
    header = {"alg": "HS256", "typ": "JWT"}
    signing_input = f"{_b64e_json(header)}.{_b64e_json(payload)}"
    sig = hmac.new(_signing_key(settings), signing_input.encode(), hashlib.sha256).digest()
    return f"{signing_input}.{_b64e(sig)}"


def decode_token(token: str, *, settings: Settings | None = None) -> dict[str, Any] | None:
    """Verify signature + expiry; return the payload dict or ``None`` if invalid."""
    settings = settings or get_settings()
    try:
        header_b64, payload_b64, sig_b64 = token.split(".")
    except ValueError:
        return None
    signing_input = f"{header_b64}.{payload_b64}"
    expected = hmac.new(_signing_key(settings), signing_input.encode(), hashlib.sha256).digest()
    if not hmac.compare_digest(_b64d(sig_b64), expected):
        return None
    try:
        payload: dict[str, Any] = json.loads(_b64d(payload_b64))
    except (ValueError, TypeError):
        return None
    if int(payload.get("exp", 0)) < int(time.time()):
        return None
    return payload


# ── base64url helpers (no padding) ───────────────────────────────────────────
def _b64e(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def _b64d(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def _b64e_json(obj: dict[str, Any]) -> str:
    return _b64e(json.dumps(obj, separators=(",", ":"), sort_keys=True).encode())
