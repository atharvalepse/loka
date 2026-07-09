"""Executive analytics — one pre-computed bundle for the Analytics page.

Everything is derived from LOKA's own tables (post_metrics, aggregates,
mentions) — never an external call on page load (architecture rule 1).
"""

from __future__ import annotations

from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.timezone import now_ist
from app.models.aggregate import Aggregate
from app.models.mention import Mention
from app.models.post_metric import PostMetric

# Display order for the best-time heatmap.
WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


def best_posting_times(db: Session, politician_id: int, *, days: int = 30) -> dict:
    """Average engagement per (weekday, hour) cell + the top 3 slots."""
    since = now_ist() - timedelta(days=days)
    rows = list(
        db.execute(
            select(PostMetric).where(
                PostMetric.politician_id == politician_id,
                PostMetric.captured_at >= since,
            )
        )
        .scalars()
        .all()
    )
    sums = [[0.0] * 24 for _ in range(7)]
    counts = [[0] * 24 for _ in range(7)]
    for m in rows:
        wd = m.captured_at.weekday()
        hr = m.captured_at.hour
        sums[wd][hr] += m.likes + m.comments_count + m.shares + m.saves
        counts[wd][hr] += 1
    grid = [
        [round(sums[d][h] / counts[d][h]) if counts[d][h] else 0 for h in range(24)]
        for d in range(7)
    ]
    peak = max((v for row in grid for v in row), default=0)
    ranked = sorted(
        ((grid[d][h], d, h) for d in range(7) for h in range(24) if grid[d][h] > 0),
        reverse=True,
    )
    slots = [{"day": WEEKDAYS[d], "hour": h, "score": v} for v, d, h in ranked[:3]]
    return {"grid": grid, "weekdays": WEEKDAYS, "peak": peak, "top_slots": slots}


def executive_summary(db: Session, politician_id: int, *, window_hours: int = 168) -> dict:
    """Headline KPIs + platform engagement split for the window."""
    since = now_ist() - timedelta(hours=window_hours)

    totals = db.execute(
        select(
            func.coalesce(func.sum(PostMetric.reach), 0),
            func.coalesce(func.sum(PostMetric.impressions), 0),
            func.coalesce(
                func.sum(
                    PostMetric.likes
                    + PostMetric.comments_count
                    + PostMetric.shares
                    + PostMetric.saves
                ),
                0,
            ),
        ).where(PostMetric.politician_id == politician_id, PostMetric.captured_at >= since)
    ).one()
    reach, impressions, engagement = (int(totals[0]), int(totals[1]), int(totals[2]))

    sentiment = float(
        db.execute(
            select(func.coalesce(func.avg(Aggregate.sentiment_score), 0)).where(
                Aggregate.politician_id == politician_id, Aggregate.bucket_hour >= since
            )
        ).scalar_one()
    )
    mentions = int(
        db.execute(
            select(func.count(Mention.id)).where(
                Mention.politician_id == politician_id, Mention.platform_ts >= since
            )
        ).scalar_one()
    )

    by_platform_rows = db.execute(
        select(
            PostMetric.platform,
            func.coalesce(
                func.sum(
                    PostMetric.likes
                    + PostMetric.comments_count
                    + PostMetric.shares
                    + PostMetric.saves
                ),
                0,
            ),
        )
        .where(PostMetric.politician_id == politician_id, PostMetric.captured_at >= since)
        .group_by(PostMetric.platform)
    ).all()

    return {
        "reach": reach,
        "impressions": impressions,
        "engagement": engagement,
        "engagement_rate_pct": round(100 * engagement / reach, 2) if reach else 0.0,
        "avg_sentiment": round(sentiment, 1),
        "mentions": mentions,
        "engagement_by_platform": {p: int(e) for p, e in by_platform_rows},
    }
