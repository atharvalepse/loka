"""Auth request/response shapes."""

from __future__ import annotations

from pydantic import BaseModel, Field


class RegisterIn(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=8, max_length=200)
    role: str = "strategist"
    politician_id: int | None = None


class LoginIn(BaseModel):
    email: str
    password: str
    # Required when the account has TOTP 2FA enabled.
    totp_code: str | None = None


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user_id: int
    role: str
    politician_id: int | None = None


class UserOut(BaseModel):
    id: int
    email: str
    role: str
    politician_id: int | None = None
    is_active: bool
