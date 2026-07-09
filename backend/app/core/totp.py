"""TOTP two-factor auth (RFC 6238) — stdlib only, like the rest of app.core.auth.

Standard 30-second window, 6 digits, SHA-1 (what authenticator apps expect).
Verification checks the adjacent windows (±1) to absorb clock drift.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
import struct
import time


def generate_secret() -> str:
    """Return a new base32 secret suitable for authenticator apps."""
    return base64.b32encode(secrets.token_bytes(20)).decode().rstrip("=")


def provisioning_uri(secret: str, *, account: str, issuer: str = "LOKA") -> str:
    """otpauth:// URI encodable as a QR code by the frontend."""
    return f"otpauth://totp/{issuer}:{account}?secret={secret}&issuer={issuer}&digits=6&period=30"


def _code_at(secret: str, counter: int) -> str:
    key = base64.b32decode(secret + "=" * (-len(secret) % 8), casefold=True)
    msg = struct.pack(">Q", counter)
    digest = hmac.new(key, msg, hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    code = (struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF) % 1_000_000
    return f"{code:06d}"


def current_code(secret: str, *, at: float | None = None) -> str:
    """The valid 6-digit code for the current 30s window (test hook via ``at``)."""
    counter = int((at if at is not None else time.time()) // 30)
    return _code_at(secret, counter)


def verify_code(secret: str, code: str, *, at: float | None = None) -> bool:
    """Constant-time verify against the current window ±1."""
    if not secret or not code:
        return False
    counter = int((at if at is not None else time.time()) // 30)
    candidate = code.strip().replace(" ", "")
    return any(
        hmac.compare_digest(_code_at(secret, counter + drift), candidate) for drift in (-1, 0, 1)
    )
