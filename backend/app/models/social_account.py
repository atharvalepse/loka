"""SocialAccount — one connected listening/publishing channel for a politician.

Connection is provider-agnostic: in demo mode the Fake provider "connects"
instantly with synthetic health data; live providers perform real OAuth via
``app.clients``. Tokens themselves stay on the ``politicians`` row (encrypted)
or with the provider client — this table only tracks presence + health.
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base

PLATFORMS = (
    "instagram",
    "facebook",
    "x",
    "linkedin",
    "youtube",
    "tiktok",
    "threads",
    "pinterest",
    "google_business",
)
ACCOUNT_STATUSES = ("connected", "expiring", "error", "disconnected")


class SocialAccount(Base):
    __tablename__ = "social_accounts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    politician_id: Mapped[int] = mapped_column(
        ForeignKey("politicians.id", ondelete="CASCADE"), index=True, nullable=False
    )
    platform: Mapped[str] = mapped_column(String(20), nullable=False)
    handle: Mapped[str] = mapped_column(String(120), nullable=False)
    display_name: Mapped[str | None] = mapped_column(String(160))
    status: Mapped[str] = mapped_column(String(16), default="connected", nullable=False)
    # 0–100 token/permission health from the provider's health check.
    health: Mapped[int] = mapped_column(Integer, default=100, nullable=False)
    followers: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    meta: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    connected_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    last_synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    __table_args__ = (
        UniqueConstraint("politician_id", "platform", "handle", name="uq_social_account"),
    )
