"""Studio (future modules) request/response shapes."""

from __future__ import annotations

from pydantic import BaseModel, Field


class SpeechIn(BaseModel):
    topic: str = Field(min_length=2, max_length=300)
    occasion: str = "a public address"
    tone: str = "inspirational"


class ManifestoIn(BaseModel):
    pass  # grounded entirely in tracked issues


class TownhallIn(BaseModel):
    statement: str = Field(min_length=3, max_length=1000)


class GeneratedOut(BaseModel):
    politician_id: int
    kind: str  # speech | manifesto | townhall
    content: str
    grounded_on: list[str]
    model_used: str
    generated_at: str


class ForecastPointOut(BaseModel):
    day: str
    score: float
    kind: str  # history | forecast


class ForecastOut(BaseModel):
    politician_id: int
    points: list[ForecastPointOut]
    slope_per_day: float
    direction: str
    projected_30d: float
    generated_at: str


class PlanGenerateIn(BaseModel):
    weeks: int = Field(default=12, ge=1, le=13)


class ContentItemOut(BaseModel):
    id: int
    scheduled_date: str
    channel: str
    kind: str
    topic: str | None
    title: str
    body: str | None
    best_time: str | None
    status: str
    campaign_id: int | None = None
    approved_by: str | None = None
    published_at: str | None = None


class ContentItemCreateIn(BaseModel):
    scheduled_date: str  # ISO date
    channel: str
    kind: str = "post"
    title: str = Field(min_length=1, max_length=200)
    topic: str | None = None
    body: str | None = None
    best_time: str | None = None
    status: str = "draft"
    campaign_id: int | None = None


class ContentItemUpdateIn(BaseModel):
    scheduled_date: str | None = None
    channel: str | None = None
    title: str | None = Field(default=None, min_length=1, max_length=200)
    topic: str | None = None
    body: str | None = None
    best_time: str | None = None
    status: str | None = None
    campaign_id: int | None = None


class PlanOut(BaseModel):
    politician_id: int
    weeks: int
    items: list[ContentItemOut]
    generated_at: str
