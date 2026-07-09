"""Intelligence module response shapes."""

from __future__ import annotations

from pydantic import BaseModel


class SourceStatOut(BaseModel):
    source: str
    mentions: int
    share_pct: float
    avg_sentiment: float
    negative_pct: float


class MediaOut(BaseModel):
    politician_id: int
    window_hours: int
    total: int
    sources: list[SourceStatOut]
    generated_at: str


class SegmentOut(BaseModel):
    segment: str
    mentions: int
    negative_pct: float


class ElectionOut(BaseModel):
    politician_id: int
    support_score: int
    momentum_score: int
    win_probability: int
    confidence_low: int
    confidence_high: int
    data_points: int
    support_breakdown: dict[str, float]
    voter_segments: list[SegmentOut]
    generated_at: str


class ContenderOut(BaseModel):
    name: str
    party: str | None
    is_self: bool
    mentions: int
    share_of_voice: float
    avg_sentiment: float
    momentum: float


class OppositionOut(BaseModel):
    politician_id: int
    window_hours: int
    contenders: list[ContenderOut]
    generated_at: str
