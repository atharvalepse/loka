"""AppUser — an authenticated operator of LOKA (strategist, staffer, admin).

Distinct from ``Politician`` (the subject being monitored). A user is scoped to
one politician via ``politician_id``; an ``admin`` with ``politician_id IS NULL``
may access every politician. Passwords are stored as PBKDF2 hashes only.
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base

# Roles, least → most privilege.
ROLE_VIEWER = "viewer"
ROLE_STRATEGIST = "strategist"
ROLE_ADMIN = "admin"
VALID_ROLES = {ROLE_VIEWER, ROLE_STRATEGIST, ROLE_ADMIN}


class AppUser(Base):
    __tablename__ = "app_users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    # PBKDF2 hash string (never the plaintext) — see app.core.auth.
    hashed_password: Mapped[str] = mapped_column(String(512), nullable=False)
    role: Mapped[str] = mapped_column(String(16), default=ROLE_STRATEGIST, nullable=False)
    # Scope: which politician this user may access. NULL + admin => all politicians.
    politician_id: Mapped[int | None] = mapped_column(
        ForeignKey("politicians.id", ondelete="SET NULL"), index=True
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    # ── Profile ──────────────────────────────────────────────────────────
    full_name: Mapped[str | None] = mapped_column(String(120))
    username: Mapped[str | None] = mapped_column(String(60), unique=True, index=True)
    bio: Mapped[str | None] = mapped_column(Text)
    company: Mapped[str | None] = mapped_column(String(120))
    website: Mapped[str | None] = mapped_column(String(200))
    phone: Mapped[str | None] = mapped_column(String(30))
    avatar_url: Mapped[str | None] = mapped_column(String(500))
    # {"x": "...", "linkedin": "...", "instagram": "..."}
    socials: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    # Notification/privacy/appearance preferences (see schemas.account.Preferences).
    prefs: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)

    # ── Security ─────────────────────────────────────────────────────────
    # Base32 TOTP secret; non-NULL means 2FA is enabled (RFC 6238, stdlib only).
    totp_secret: Mapped[str | None] = mapped_column(String(64))

    # ── Billing (demo tier model; Stripe slots in via app.clients later) ─
    plan: Mapped[str] = mapped_column(String(20), default="free", nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    def can_access(self, politician_id: int) -> bool:
        """True if this user may read/act on the given politician."""
        if not self.is_active:
            return False
        if self.role == ROLE_ADMIN and self.politician_id is None:
            return True
        return self.politician_id == politician_id
