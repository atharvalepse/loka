"""Pulse module read endpoints (DB only — architecture rule 1).

Emotion intelligence rolls up ``mentions.emotion`` over a time window. Narrative
detection endpoints will join here in the next P1 slice.
"""

from __future__ import annotations

from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.timezone import now_ist
from app.database import get_db
from app.models.mention import Mention
from app.models.politician import Politician
from app.schemas.pulse import (
    EmotionSample,
    EmotionSlice,
    NarrativeOut,
    PulseEmotionsOut,
    PulseNarrativesOut,
)
from app.services.emotion import EMOTIONS
from app.services.narratives import detect_narratives

router = APIRouter(prefix="/api/pulse", tags=["pulse"])


def _require(db: Session, politician_id: int) -> Politician:
    pol = db.get(Politician, politician_id)
    if pol is None:
        raise HTTPException(status_code=404, detail="politician not found")
    return pol


@router.get("/{politician_id}/emotions", response_model=PulseEmotionsOut)
def emotions(
    politician_id: int,
    window_hours: int = Query(default=168, ge=1, le=720),
    db: Session = Depends(get_db),
) -> PulseEmotionsOut:
    """Emotion distribution over the window (default 7 days)."""
    pol = _require(db, politician_id)
    cutoff = now_ist() - timedelta(hours=window_hours)

    rows = (
        db.execute(
            select(Mention)
            .where(
                Mention.politician_id == pol.id,
                Mention.emotion.is_not(None),
                Mention.platform_ts >= cutoff,
            )
            .order_by(Mention.emotion_score.desc().nullslast())
        )
        .scalars()
        .all()
    )

    counts: dict[str, int] = {e: 0 for e in EMOTIONS}
    samples: list[EmotionSample] = []
    for m in rows:
        emo = m.emotion or ""
        if emo in counts:
            counts[emo] += 1
        # One representative (highest-confidence) sample per emotion.
        if m.raw_text and emo and not any(s.emotion == emo for s in samples):
            samples.append(
                EmotionSample(
                    text=m.raw_text[:280],
                    emotion=emo,
                    confidence=m.emotion_score or 0.0,
                    platform=m.platform,
                )
            )

    total = sum(counts.values())
    slices = [
        EmotionSlice(
            emotion=e,
            count=counts[e],
            pct=round(100 * counts[e] / total, 1) if total else 0.0,
        )
        for e in EMOTIONS
    ]
    slices.sort(key=lambda s: s.count, reverse=True)
    dominant = slices[0].emotion if total and slices[0].count > 0 else None

    return PulseEmotionsOut(
        politician_id=pol.id,
        window_hours=window_hours,
        total_classified=total,
        dominant_emotion=dominant,
        emotions=slices,
        samples=samples,
        generated_at=now_ist().isoformat(),
    )


@router.get("/{politician_id}/narratives", response_model=PulseNarrativesOut)
def narratives(
    politician_id: int,
    window_hours: int = Query(default=168, ge=1, le=720),
    db: Session = Depends(get_db),
) -> PulseNarrativesOut:
    """Emerging / positive / negative narratives over the window (default 7 days)."""
    pol = _require(db, politician_id)
    found = detect_narratives(db, pol.id, window_hours)
    out = [
        NarrativeOut(
            topic=n.topic,
            polarity=n.polarity,
            status=n.status,
            mentions=n.mentions,
            negative_pct=n.negative_pct,
            momentum=n.momentum,
            sample_texts=n.sample_texts,
        )
        for n in found
    ]
    return PulseNarrativesOut(
        politician_id=pol.id,
        window_hours=window_hours,
        narratives=out,
        emerging=[n.topic for n in found if n.status == "emerging"],
        generated_at=now_ist().isoformat(),
    )
