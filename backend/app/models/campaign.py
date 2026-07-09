"""Campaign + CampaignTask — the marketing/field campaign planner.

A campaign bundles a goal, budget, audience and platform mix over a date range;
tasks/milestones hang off it. Analytics are computed on read from the same
pre-aggregated mention/sentiment data as the rest of LOKA (no external calls).
"""

from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base

CAMPAIGN_STATUSES = ("draft", "active", "paused", "completed")
TASK_STATUSES = ("todo", "doing", "done")


class Campaign(Base):
    __tablename__ = "campaigns"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    politician_id: Mapped[int] = mapped_column(
        ForeignKey("politicians.id", ondelete="CASCADE"), index=True, nullable=False
    )
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    goal: Mapped[str | None] = mapped_column(String(200))
    description: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(12), default="draft", nullable=False)
    budget_total: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    budget_spent: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    # {"segments": ["students", ...], "locations": ["Pune", ...], "age": "18-35"}
    audience: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    platforms: Mapped[list] = mapped_column(JSONB, default=list, nullable=False)
    topics: Mapped[list] = mapped_column(JSONB, default=list, nullable=False)
    color: Mapped[str | None] = mapped_column(String(16))
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date] = mapped_column(Date, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class CampaignTask(Base):
    __tablename__ = "campaign_tasks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        ForeignKey("campaigns.id", ondelete="CASCADE"), index=True, nullable=False
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    assignee: Mapped[str | None] = mapped_column(String(120))
    status: Mapped[str] = mapped_column(String(8), default="todo", nullable=False)
    is_milestone: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    due_date: Mapped[date | None] = mapped_column(Date)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
