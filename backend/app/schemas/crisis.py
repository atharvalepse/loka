"""Crisis module (threat score + alerts feed) response shapes."""

from __future__ import annotations

from pydantic import BaseModel


class ThreatScoreOut(BaseModel):
    politician_id: int
    score: int
    severity: str
    components: dict[str, int]
    window_hours: int
    negative_mentions: int
    generated_at: str


class AlertOut(BaseModel):
    id: int
    kind: str
    severity: str
    title: str
    body: str | None
    threat_score: int | None
    created_at: str


class AlertsOut(BaseModel):
    politician_id: int
    alerts: list[AlertOut]
    generated_at: str
