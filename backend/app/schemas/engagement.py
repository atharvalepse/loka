"""Engagement (Citizen Inbox + AI replies) request/response shapes."""

from __future__ import annotations

from pydantic import BaseModel


class InboxItem(BaseModel):
    mention_id: int
    text: str
    category: str
    confidence: float
    sentiment_label: str | None
    platform: str
    platform_ts: str | None


class InboxOut(BaseModel):
    politician_id: int
    counts: dict[str, int]
    items: list[InboxItem]
    generated_at: str


class ReplyIn(BaseModel):
    # Either reply to a stored mention by id, or pass raw text directly.
    mention_id: int | None = None
    text: str | None = None
    tone: str = "friendly"
    category: str | None = None


class ReplyOut(BaseModel):
    politician_id: int
    category: str
    tone: str
    reply: str
    model_used: str
    generated_at: str
