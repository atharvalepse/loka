"""P4 Intelligence: media, election readiness, voter segments, opposition."""

from __future__ import annotations

from datetime import timedelta

from app.api.intelligence import election, media, opposition
from app.core.timezone import floor_to_hour_ist, now_ist
from app.models.aggregate import Aggregate
from app.models.competitor import Competitor
from app.models.mention import Mention
from app.models.politician import Politician
from sqlalchemy.orm import Session


def _seed(db: Session) -> Politician:
    pol = Politician(name="Intel Demo", constituency="Pune")
    db.add(pol)
    db.commit()
    db.refresh(pol)
    now = floor_to_hour_ist(now_ist())
    # Rising sentiment aggregates over a 2-week window.
    for h in range(0, 14 * 24, 6):
        score = 50 + (14 * 24 - h) // 48  # older lower, recent higher
        db.add(
            Aggregate(
                politician_id=pol.id,
                bucket_hour=now - timedelta(hours=h),
                sentiment_score=min(score, 80),
                positive_count=6,
                negative_count=2,
                neutral_count=2,
                top_topics=[],
                is_spike=False,
            )
        )
    # Mentions across sources, topics, sentiment.
    for i in range(12):
        db.add(
            Mention(
                politician_id=pol.id,
                platform=["x", "youtube", "news", "reddit"][i % 4],
                source_type="mention",
                platform_mention_id=f"intel-{i}",
                raw_text="water and jobs issue",
                sentiment_score=0.2 if i % 3 else -0.4,
                sentiment_label="positive" if i % 3 else "negative",
                topics=["water", "employment"],
                platform_ts=now - timedelta(hours=i * 4),
                processed=True,
            )
        )
    db.commit()
    return pol


def test_media_intelligence(db_session: Session) -> None:
    pol = _seed(db_session)
    out = media(pol.id, window_hours=336, db=db_session)
    assert out.total == 12
    sources = {s.source for s in out.sources}
    assert {"x", "youtube", "news", "reddit"} <= sources
    assert abs(sum(s.share_pct for s in out.sources) - 100.0) < 1.0


def test_election_readiness(db_session: Session) -> None:
    pol = _seed(db_session)
    out = election(pol.id, window_hours=336, db=db_session)
    assert 0 <= out.support_score <= 100
    assert 0 <= out.win_probability <= 100
    assert out.confidence_low <= out.win_probability <= out.confidence_high
    # Support breakdown shares are present.
    assert "core" in out.support_breakdown and "opposition" in out.support_breakdown
    # Voter segments include the canonical set.
    segs = {s.segment for s in out.voter_segments}
    assert "students" in segs and "farmers" in segs


def test_opposition_landscape(db_session: Session) -> None:
    pol = _seed(db_session)
    db_session.add(
        Competitor(
            politician_id=pol.id,
            name="Rival Patil",
            party="Opposition",
            tracked_mentions=500,
            avg_sentiment=-0.1,
            momentum=0.05,
        )
    )
    db_session.commit()

    out = opposition(pol.id, window_hours=336, db=db_session)
    names = {c.name for c in out.contenders}
    assert "Rival Patil" in names and "Intel Demo" in names
    # Shares sum to ~100 and exactly one contender is the politician.
    assert abs(sum(c.share_of_voice for c in out.contenders) - 100.0) < 1.0
    assert sum(1 for c in out.contenders if c.is_self) == 1
