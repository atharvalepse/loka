"""Opposition monitoring (P4): share-of-voice + sentiment vs tracked competitors."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.timezone import now_ist
from app.models.competitor import Competitor
from app.models.mention import Mention


@dataclass
class Contender:
    name: str
    party: str | None
    is_self: bool
    mentions: int
    share_of_voice: float  # 0..100
    avg_sentiment: float  # -1..1
    momentum: float  # -1..1


def opposition_landscape(
    db: Session, politician_id: int, politician_name: str, window_hours: int = 168
) -> list[Contender]:
    """Rank the politician against tracked competitors by share of voice."""
    since = now_ist() - timedelta(hours=window_hours)

    self_mentions = int(
        db.execute(
            select(func.count(Mention.id)).where(
                Mention.politician_id == politician_id,
                Mention.platform_ts >= since,
            )
        ).scalar_one()
    )
    self_scores = (
        db.execute(
            select(func.avg(Mention.sentiment_score)).where(
                Mention.politician_id == politician_id,
                Mention.platform_ts >= since,
                Mention.sentiment_score.is_not(None),
            )
        ).scalar_one()
        or 0.0
    )

    competitors = (
        db.execute(select(Competitor).where(Competitor.politician_id == politician_id))
        .scalars()
        .all()
    )

    rows: list[tuple[str, str | None, bool, int, float, float]] = [
        (politician_name, None, True, self_mentions, float(self_scores), 0.0)
    ]
    for c in competitors:
        rows.append((c.name, c.party, False, c.tracked_mentions, c.avg_sentiment, c.momentum))

    total = sum(r[3] for r in rows) or 1
    out = [
        Contender(
            name=name,
            party=party,
            is_self=is_self,
            mentions=n,
            share_of_voice=round(100 * n / total, 1),
            avg_sentiment=round(sentiment, 3),
            momentum=round(mom, 3),
        )
        for (name, party, is_self, n, sentiment, mom) in rows
    ]
    out.sort(key=lambda c: c.share_of_voice, reverse=True)
    return out
