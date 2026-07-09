"""Intelligence (P4): media intelligence, election readiness, voter segments.

All computed from our own pre-computed data (mentions + aggregates), respecting
architecture rule 1. Opposition monitoring (which needs tracked competitors) lives
alongside in ``app.services.opposition``.
"""

from __future__ import annotations

import math
from collections import Counter
from dataclasses import dataclass, field
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.timezone import now_ist
from app.models.aggregate import Aggregate
from app.models.mention import Mention

# Heuristic mapping of civic topics -> voter segments they most affect.
_TOPIC_SEGMENTS: dict[str, tuple[str, ...]] = {
    "employment": ("students", "business_owners"),
    "education": ("students", "women"),
    "healthcare": ("women", "senior_citizens"),
    "water": ("women", "farmers"),
    "electricity": ("farmers", "business_owners"),
    "roads": ("business_owners", "farmers"),
    "safety": ("women", "senior_citizens"),
    "corruption": ("business_owners", "students"),
    "events": ("students",),
}
SEGMENTS = ("students", "farmers", "women", "business_owners", "senior_citizens")


@dataclass
class SourceStat:
    source: str
    mentions: int
    share_pct: float
    avg_sentiment: float  # -1..1
    negative_pct: float


@dataclass
class MediaIntelligence:
    window_hours: int
    total: int
    sources: list[SourceStat] = field(default_factory=list)


@dataclass
class ElectionReadiness:
    support_score: int  # 0..100
    momentum_score: int  # 0..100 (50 = flat)
    win_probability: int  # 0..100
    confidence_low: int
    confidence_high: int
    data_points: int
    support_breakdown: dict[str, float]  # core/swing/opposition shares (0..100)


def media_intelligence(
    db: Session, politician_id: int, window_hours: int = 168
) -> MediaIntelligence:
    """Share of voice + sentiment by source (platform) over the window."""
    since = now_ist() - timedelta(hours=window_hours)
    rows = (
        db.execute(
            select(Mention).where(
                Mention.politician_id == politician_id,
                Mention.platform_ts >= since,
            )
        )
        .scalars()
        .all()
    )
    by_source: dict[str, list[Mention]] = {}
    for m in rows:
        by_source.setdefault(m.platform, []).append(m)

    total = len(rows)
    stats: list[SourceStat] = []
    for source, items in by_source.items():
        n = len(items)
        scored = [m.sentiment_score for m in items if m.sentiment_score is not None]
        neg = sum(1 for m in items if m.sentiment_label == "negative")
        stats.append(
            SourceStat(
                source=source,
                mentions=n,
                share_pct=round(100 * n / total, 1) if total else 0.0,
                avg_sentiment=round(sum(scored) / len(scored), 3) if scored else 0.0,
                negative_pct=round(100 * neg / n, 1) if n else 0.0,
            )
        )
    stats.sort(key=lambda s: s.mentions, reverse=True)
    return MediaIntelligence(window_hours=window_hours, total=total, sources=stats)


def _support_breakdown(db: Session, politician_id: int, since) -> tuple[dict[str, float], int]:  # type: ignore[no-untyped-def]
    """Core / swing / opposition shares from sentiment label distribution."""
    rows = (
        db.execute(
            select(Mention.sentiment_label).where(
                Mention.politician_id == politician_id,
                Mention.platform_ts >= since,
                Mention.sentiment_label.is_not(None),
            )
        )
        .scalars()
        .all()
    )
    total = len(rows)
    if not total:
        return {"core": 0.0, "swing": 0.0, "opposition": 0.0, "undecided": 100.0}, 0
    c = Counter(rows)
    pos, neg, neu = c.get("positive", 0), c.get("negative", 0), c.get("neutral", 0)
    return (
        {
            "core": round(100 * pos / total, 1),
            "opposition": round(100 * neg / total, 1),
            "swing": round(100 * neu / total / 2, 1),
            "undecided": round(100 * neu / total / 2, 1),
        },
        total,
    )


def election_readiness(
    db: Session, politician_id: int, window_hours: int = 336
) -> ElectionReadiness:
    """Public-support + momentum + win-probability with a confidence band."""
    now = now_ist()
    since = now - timedelta(hours=window_hours)
    mid = now - timedelta(hours=window_hours / 2)

    aggs = (
        db.execute(
            select(Aggregate)
            .where(Aggregate.politician_id == politician_id, Aggregate.bucket_hour >= since)
            .order_by(Aggregate.bucket_hour.asc())
        )
        .scalars()
        .all()
    )
    recent = [a.sentiment_score for a in aggs if a.bucket_hour >= mid]
    older = [a.sentiment_score for a in aggs if a.bucket_hour < mid]
    support = (
        round(sum(recent) / len(recent))
        if recent
        else (round(sum(a.sentiment_score for a in aggs) / len(aggs)) if aggs else 50)
    )
    recent_avg = sum(recent) / len(recent) if recent else support
    older_avg = sum(older) / len(older) if older else recent_avg
    # Momentum: map the delta (-50..+50) onto 0..100 with 50 = flat.
    delta = recent_avg - older_avg
    momentum = max(0, min(100, round(50 + delta)))

    # Win probability: logistic squash of a support/momentum blend around 50.
    blend = 0.7 * support + 0.3 * momentum
    win = round(100 / (1 + math.exp(-(blend - 50) / 12)))

    breakdown, data_points = _support_breakdown(db, politician_id, since)
    # Confidence margin shrinks with more data (±3..±15 pts).
    margin = max(3, round(15 - min(data_points, 600) / 600 * 12))
    return ElectionReadiness(
        support_score=support,
        momentum_score=momentum,
        win_probability=win,
        confidence_low=max(0, win - margin),
        confidence_high=min(100, win + margin),
        data_points=data_points,
        support_breakdown=breakdown,
    )


def voter_segments(
    db: Session, politician_id: int, window_hours: int = 336
) -> dict[str, dict[str, float]]:
    """Estimate which voter segments are engaged + their sentiment, from topics."""
    since = now_ist() - timedelta(hours=window_hours)
    rows = (
        db.execute(
            select(Mention).where(
                Mention.politician_id == politician_id,
                Mention.platform_ts >= since,
            )
        )
        .scalars()
        .all()
    )
    seg_total: Counter[str] = Counter()
    seg_neg: Counter[str] = Counter()
    for m in rows:
        segs: set[str] = set()
        for t in m.topics or []:
            for s in _TOPIC_SEGMENTS.get(t, ()):
                segs.add(s)
        for s in segs:
            seg_total[s] += 1
            if m.sentiment_label == "negative":
                seg_neg[s] += 1
    out: dict[str, dict[str, float]] = {}
    for s in SEGMENTS:
        total = seg_total.get(s, 0)
        out[s] = {
            "mentions": total,
            "negative_pct": round(100 * seg_neg.get(s, 0) / total, 1) if total else 0.0,
        }
    return out
