"""Crisis intelligence (P5): composite 0-100 Threat Score + alerts feed.

The Threat Score blends five signals — virality, reach, media coverage,
influencer impact, and opposition amplification — each scored 0-100 from our own
data, then weighted. It promotes a raw spike into a quantified, explainable threat.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.timezone import floor_to_hour_ist, now_ist
from app.models.competitor import Competitor
from app.models.mention import Mention
from app.models.post_metric import PostMetric
from app.services.spike import seven_day_hourly_avg_negative

# Component weights (sum to 1.0).
_WEIGHTS = {
    "virality": 0.30,
    "reach": 0.20,
    "media_coverage": 0.20,
    "influencer_impact": 0.15,
    "opposition_amplification": 0.15,
}


@dataclass
class ThreatScore:
    score: int  # 0..100
    severity: str  # calm | watch | elevated | high | critical
    components: dict[str, int]
    window_hours: int
    negative_mentions: int


def _clamp(v: float) -> int:
    return int(max(0, min(100, round(v))))


def _severity(score: int) -> str:
    if score >= 85:
        return "critical"
    if score >= 65:
        return "high"
    if score >= 40:
        return "elevated"
    if score >= 20:
        return "watch"
    return "calm"


def compute_threat_score(db: Session, politician_id: int, window_hours: int = 24) -> ThreatScore:
    """Composite crisis threat score over a recent window (default 24h)."""
    now = floor_to_hour_ist(now_ist())
    since = now - timedelta(hours=window_hours)

    neg = (
        db.execute(
            select(Mention).where(
                Mention.politician_id == politician_id,
                Mention.sentiment_label == "negative",
                Mention.platform_ts >= since,
            )
        )
        .scalars()
        .all()
    )
    neg_count = len(neg)

    # 1. Virality — negative volume vs the 7-day hourly baseline. Anchor the
    # baseline at the START of the scoring window (`since`) so the current surge
    # doesn't leak into its own baseline and suppress the score during a crisis.
    baseline = seven_day_hourly_avg_negative(db, politician_id, since) or 0.1
    hourly_now = neg_count / max(window_hours, 1)
    virality = _clamp((hourly_now / (baseline * 3)) * 100)  # 3x baseline ~ full

    # 2. Reach — impressions of negative-heavy posts in the window.
    neg_reach = int(
        db.execute(
            select(func.coalesce(func.sum(PostMetric.reach), 0)).where(
                PostMetric.politician_id == politician_id,
                PostMetric.captured_at >= since,
                PostMetric.react_angry + PostMetric.react_sad
                > PostMetric.react_like + PostMetric.react_love,
            )
        ).scalar_one()
    )
    reach = _clamp(neg_reach / 50_000 * 100)  # 50k negative reach ~ full

    # 3. Media coverage — negative mentions from news/portal sources.
    media_neg = sum(1 for m in neg if m.platform in ("news", "youtube"))
    media_coverage = _clamp(media_neg / 10 * 100)  # 10 negative media hits ~ full

    # 4. Influencer impact — biggest single negative mention by likes.
    max_likes = max((m.likes_count for m in neg), default=0)
    influencer_impact = _clamp(max_likes / 5_000 * 100)  # a 5k-like attack ~ full

    # 5. Opposition amplification — competitors gaining momentum against us.
    comps = (
        db.execute(select(Competitor).where(Competitor.politician_id == politician_id))
        .scalars()
        .all()
    )
    opp_mom = max((c.momentum for c in comps), default=0.0)
    opposition_amplification = _clamp(max(0.0, opp_mom) * 100 + (20 if media_neg else 0))

    components = {
        "virality": virality,
        "reach": reach,
        "media_coverage": media_coverage,
        "influencer_impact": influencer_impact,
        "opposition_amplification": opposition_amplification,
    }
    score = _clamp(sum(components[k] * w for k, w in _WEIGHTS.items()))
    return ThreatScore(
        score=score,
        severity=_severity(score),
        components=components,
        window_hours=window_hours,
        negative_mentions=neg_count,
    )
