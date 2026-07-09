"""War Room (flagship) request/response shapes."""

from __future__ import annotations

from pydantic import BaseModel, Field


class WarRoomAskIn(BaseModel):
    question: str = Field(min_length=1, max_length=1000)
    window_hours: int = Field(default=168, ge=1, le=720)


class Evidence(BaseModel):
    """A grounded fact drawn from our own monitoring data (the 'citation')."""

    label: str
    detail: str


class WarRoomAnswer(BaseModel):
    politician_id: int
    question: str
    explanation: str
    evidence: list[Evidence]
    recommendations: list[str]
    confidence: float  # 0..1
    confidence_label: str  # low | moderate | high
    data_window_hours: int
    data_points: int
    model_used: str  # anthropic | openrouter | fake
    generated_at: str
