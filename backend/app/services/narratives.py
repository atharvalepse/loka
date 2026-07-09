"""Narrative detection (P1 / Pulse).

A *narrative* is a recurring theme (keyed by topic) that people are talking about,
characterised by its polarity (positive / negative / mixed) and its momentum
(growing vs fading across the window). This lets the Pulse module surface
"emerging narratives", "positive narratives", and "negative narratives" without a
new table — it is computed on read from ``mentions`` (topics + sentiment + time),
respecting architecture rule 1.

The core ``build_narratives`` is a pure function over lightweight tuples so it is
unit-testable without a database; ``detect_narratives`` is the DB wrapper.
"""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.timezone import now_ist
from app.models.mention import Mention

# A narrative needs at least this many mentions in the window to be reported.
MIN_NARRATIVE_VOLUME = 3
# Recent-half / older-half ratio above which a narrative is "emerging".
EMERGING_RATIO = 1.75


@dataclass
class Narrative:
    topic: str
    polarity: str  # positive | negative | mixed
    status: str  # emerging | growing | steady | fading
    mentions: int
    negative_pct: float  # 0..100
    momentum: float  # recent_half / max(older_half, 1), rounded
    sample_texts: list[str]


def _polarity(pos: int, neg: int, total: int) -> str:
    if total and neg / total >= 0.45:
        return "negative"
    if total and pos / total >= 0.45:
        return "positive"
    return "mixed"


def _status(recent: int, older: int) -> str:
    if older == 0 and recent >= MIN_NARRATIVE_VOLUME:
        return "emerging"
    if older and recent / older >= EMERGING_RATIO:
        return "emerging" if older <= 1 else "growing"
    if older and recent / older <= 0.5:
        return "fading"
    return "steady"


@dataclass
class _Acc:
    pos: int = 0
    neg: int = 0
    total: int = 0
    recent: int = 0
    older: int = 0


def build_narratives(
    items: list[tuple[str, str | None, datetime | None]],
    midpoint: datetime,
) -> list[Narrative]:
    """Pure core. ``items`` is ``(topic, sentiment_label, platform_ts)`` rows
    (one per topic occurrence). ``midpoint`` splits the window into older/recent
    halves for momentum."""
    agg: dict[str, _Acc] = defaultdict(_Acc)
    for topic, label, ts in items:
        if not topic:
            continue
        a = agg[topic]
        a.total += 1
        if label == "negative":
            a.neg += 1
        elif label == "positive":
            a.pos += 1
        if ts is not None and ts >= midpoint:
            a.recent += 1
        else:
            a.older += 1

    out: list[Narrative] = []
    for topic, a in agg.items():
        if a.total < MIN_NARRATIVE_VOLUME:
            continue
        out.append(
            Narrative(
                topic=topic,
                polarity=_polarity(a.pos, a.neg, a.total),
                status=_status(a.recent, a.older),
                mentions=a.total,
                negative_pct=round(100 * a.neg / a.total, 1) if a.total else 0.0,
                momentum=round(a.recent / max(a.older, 1), 2),
                sample_texts=[],
            )
        )
    # Most active narratives first; emerging ones bubble up within equal volume.
    out.sort(key=lambda n: (n.status == "emerging", n.mentions), reverse=True)
    return out


def detect_narratives(db: Session, politician_id: int, window_hours: int = 168) -> list[Narrative]:
    """Detect narratives over the window from mentions' topics + sentiment."""
    now = now_ist()
    since = now - timedelta(hours=window_hours)
    midpoint = now - timedelta(hours=window_hours / 2)

    mentions = (
        db.execute(
            select(Mention).where(
                Mention.politician_id == politician_id,
                Mention.platform_ts >= since,
            )
        )
        .scalars()
        .all()
    )

    items: list[tuple[str, str | None, datetime | None]] = []
    samples: dict[str, str] = {}
    for m in mentions:
        for topic in m.topics or []:
            items.append((topic, m.sentiment_label, m.platform_ts))
            if topic not in samples and m.raw_text:
                samples[topic] = m.raw_text[:200]

    narratives = build_narratives(items, midpoint)
    for n in narratives:
        if n.topic in samples:
            n.sample_texts = [samples[n.topic]]
    return narratives
