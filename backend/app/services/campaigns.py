"""Campaign planner — CRUD helpers + computed analytics.

Analytics are derived on read from LOKA's own pre-aggregated data (mentions,
aggregates) within the campaign window, filtered by the campaign's topics when
set. ROI is a reach-per-budget proxy until paid-media data exists.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta
from datetime import time as dtime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.logging import get_logger
from app.models.aggregate import Aggregate
from app.models.campaign import Campaign, CampaignTask
from app.models.content_item import ContentItem
from app.models.mention import Mention

log = get_logger("services.campaigns")


def _window(c: Campaign) -> tuple[datetime, datetime]:
    return (
        datetime.combine(c.start_date, dtime.min),
        datetime.combine(c.end_date + timedelta(days=1), dtime.min),
    )


def compute_analytics(db: Session, c: Campaign) -> dict:
    """Mentions / sentiment / task progress / ROI proxy for one campaign."""
    start, end = _window(c)

    mention_q = select(func.count(Mention.id)).where(
        Mention.politician_id == c.politician_id,
        Mention.platform_ts >= start,
        Mention.platform_ts < end,
    )
    sentiment_q = select(func.avg(Aggregate.sentiment_score)).where(
        Aggregate.politician_id == c.politician_id,
        Aggregate.bucket_hour >= start,
        Aggregate.bucket_hour < end,
    )
    mentions = int(db.execute(mention_q).scalar_one() or 0)
    avg_sentiment = float(db.execute(sentiment_q).scalar_one() or 0.0)

    # Topic hit-rate: share of window mentions touching the campaign's topics
    # (mentions.topics is a VARCHAR[] — use array overlap).
    topic_mentions = 0
    if c.topics:
        topic_q = select(func.count(Mention.id)).where(
            Mention.politician_id == c.politician_id,
            Mention.platform_ts >= start,
            Mention.platform_ts < end,
            Mention.topics.overlap([str(t) for t in c.topics]),
        )
        topic_mentions = int(db.execute(topic_q).scalar_one() or 0)

    tasks = list(
        db.execute(select(CampaignTask).where(CampaignTask.campaign_id == c.id)).scalars().all()
    )
    done = sum(1 for t in tasks if t.status == "done")
    content_count = int(
        db.execute(
            select(func.count(ContentItem.id)).where(ContentItem.campaign_id == c.id)
        ).scalar_one()
        or 0
    )

    # ROI proxy: engaged mentions per ₹1000 of spent budget (0 spend → null).
    roi = round(mentions / (c.budget_spent / 1000.0), 1) if c.budget_spent > 0 else None

    total_days = max(1, (c.end_date - c.start_date).days)
    elapsed = min(total_days, max(0, (date.today() - c.start_date).days))

    return {
        "mentions": mentions,
        "topic_mentions": topic_mentions,
        "avg_sentiment": round(avg_sentiment, 1),
        "tasks_total": len(tasks),
        "tasks_done": done,
        "content_items": content_count,
        "roi_mentions_per_1k": roi,
        "progress_pct": round(100 * elapsed / total_days),
        "budget_used_pct": (
            round(100 * c.budget_spent / c.budget_total) if c.budget_total > 0 else 0
        ),
    }
