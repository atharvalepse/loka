"""Competitor — an opposition entity tracked for share-of-voice + sentiment.

Owned by a Politician. In demo mode its tracked metrics are seeded; with real
data a worker would refresh ``tracked_mentions`` / ``avg_sentiment`` from the
same ingestion pipeline keyed by the competitor's handles.
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, Float, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Competitor(Base):
    __tablename__ = "competitors"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    politician_id: Mapped[int] = mapped_column(
        ForeignKey("politicians.id", ondelete="CASCADE"), index=True, nullable=False
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    party: Mapped[str | None] = mapped_column(String(120))
    handle: Mapped[str | None] = mapped_column(String(120))
    # Tracked rollups (refreshed by the worker / seeded in demo).
    tracked_mentions: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    avg_sentiment: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)  # -1..1
    momentum: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)  # -1..1
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
