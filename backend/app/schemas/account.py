"""Account & workspace request/response shapes."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field


# ── Profile ──────────────────────────────────────────────────────────────────
class ProfileOut(BaseModel):
    id: int
    email: str
    role: str
    plan: str
    full_name: str | None
    username: str | None
    bio: str | None
    company: str | None
    website: str | None
    phone: str | None
    avatar_url: str | None
    socials: dict[str, str]
    two_factor_enabled: bool
    created_at: datetime


class ProfileUpdateIn(BaseModel):
    full_name: str | None = Field(default=None, max_length=120)
    username: str | None = Field(default=None, max_length=60, pattern=r"^[a-zA-Z0-9_.-]*$")
    bio: str | None = Field(default=None, max_length=1000)
    company: str | None = Field(default=None, max_length=120)
    website: str | None = Field(default=None, max_length=200)
    phone: str | None = Field(default=None, max_length=30)
    socials: dict[str, str] | None = None


class AvatarIn(BaseModel):
    data_b64: str = Field(min_length=8)


# ── Security ─────────────────────────────────────────────────────────────────
class PasswordChangeIn(BaseModel):
    current_password: str = Field(min_length=1)
    new_password: str = Field(min_length=8, max_length=200)


class TwoFactorSetupOut(BaseModel):
    secret: str
    otpauth_uri: str


class TwoFactorCodeIn(BaseModel):
    code: str = Field(min_length=6, max_length=8)


class SessionOut(BaseModel):
    id: int
    user_agent: str | None
    ip: str | None
    current: bool
    created_at: datetime
    last_seen_at: datetime


# ── API keys ─────────────────────────────────────────────────────────────────
class ApiKeyCreateIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)


class ApiKeyOut(BaseModel):
    id: int
    name: str
    prefix: str
    revoked: bool
    last_used_at: datetime | None
    created_at: datetime


class ApiKeyCreatedOut(ApiKeyOut):
    # Plaintext key — returned exactly once at creation.
    key: str


# ── Team ─────────────────────────────────────────────────────────────────────
class TeamMemberOut(BaseModel):
    id: int
    email: str
    full_name: str | None
    role: str
    is_active: bool
    created_at: datetime


class TeamInviteIn(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    role: str = "strategist"


class TeamInviteOut(TeamMemberOut):
    # Temporary password — shown once so the admin can hand it over.
    temp_password: str


class TeamUpdateIn(BaseModel):
    role: str | None = None
    is_active: bool | None = None


# ── Preferences / billing / audit ────────────────────────────────────────────
class PreferencesOut(BaseModel):
    notifications: dict[str, bool]
    privacy: dict[str, bool]


class PreferencesIn(BaseModel):
    notifications: dict[str, bool] | None = None
    privacy: dict[str, bool] | None = None


class PlanOut(BaseModel):
    key: str
    name: str
    price_inr: int
    mention_limit: int
    seats: int
    features: list[str]


class BillingOut(BaseModel):
    plan: str
    plans: list[PlanOut]
    usage_mentions_30d: int
    seats_used: int
    payment_provider: str  # "none" until Stripe/Razorpay is configured


class PlanChangeIn(BaseModel):
    plan: str


class AuditLogOut(BaseModel):
    id: int
    actor: str
    action: str
    entity: str | None
    entity_id: str | None
    detail: str | None
    ip: str | None
    created_at: datetime
