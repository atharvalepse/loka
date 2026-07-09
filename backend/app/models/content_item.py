"""ContentItem — one scheduled item in the AI-generated content calendar.

The planner lays out up to ~3 months of channel-appropriate content + field
activities, grounded in the issues people are actually discussing. Each item is a
post / visit / press event with a date, channel, suggested copy and best time.
"""

from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import Date, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base

# Distribution channels + the activity kinds that live on the calendar.
CHANNELS = ("instagram", "facebook", "x", "field_visit", "press")
KINDS = ("post", "reel", "story", "visit", "press_conf", "meeting")
# Publishing workflow: draft → pending_approval → planned (approved/scheduled)
# → done (published) | failed. "skipped" removes an item without deleting it.
STATUSES = ("draft", "pending_approval", "planned", "done", "failed", "skipped")


class ContentItem(Base):
    __tablename__ = "content_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    politician_id: Mapped[int] = mapped_column(
        ForeignKey("politicians.id", ondelete="CASCADE"), index=True, nullable=False
    )
    scheduled_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    channel: Mapped[str] = mapped_column(String(20), nullable=False)
    kind: Mapped[str] = mapped_column(String(20), nullable=False)
    topic: Mapped[str | None] = mapped_column(String(60))
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    body: Mapped[str | None] = mapped_column(Text)
    best_time: Mapped[str | None] = mapped_column(String(20))
    status: Mapped[str] = mapped_column(String(20), default="planned", nullable=False)
    campaign_id: Mapped[int | None] = mapped_column(
        ForeignKey("campaigns.id", ondelete="SET NULL"), index=True
    )
    approved_by: Mapped[str | None] = mapped_column(String(120))
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
