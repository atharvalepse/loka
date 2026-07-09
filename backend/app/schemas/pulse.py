"""Pulse module response shapes (emotion intelligence; narratives later)."""

from __future__ import annotations

from pydantic import BaseModel


class EmotionSlice(BaseModel):
    emotion: str
    count: int
    pct: float  # 0..100 share of classified mentions


class EmotionSample(BaseModel):
    text: str
    emotion: str
    confidence: float
    platform: str


class PulseEmotionsOut(BaseModel):
    politician_id: int
    window_hours: int
    total_classified: int
    dominant_emotion: str | None
    emotions: list[EmotionSlice]
    samples: list[EmotionSample]
    generated_at: str


class NarrativeOut(BaseModel):
    topic: str
    polarity: str  # positive | negative | mixed
    status: str  # emerging | growing | steady | fading
    mentions: int
    negative_pct: float
    momentum: float
    sample_texts: list[str]


class PulseNarrativesOut(BaseModel):
    politician_id: int
    window_hours: int
    narratives: list[NarrativeOut]
    emerging: list[str]
    generated_at: str
