"""P5 Crisis: threat score, alert feed, and spike->alert wiring."""

from __future__ import annotations

from datetime import timedelta

from app.api.crisis import alerts as alerts_endpoint
from app.api.crisis import threat_score as threat_endpoint
from app.clients.fcm import FakeFcmClient
from app.core.timezone import floor_to_hour_ist, now_ist
from app.models.alert import Alert
from app.models.mention import Mention
from app.models.politician import Politician
from app.services.crisis import compute_threat_score
from app.services.spike import detect_spike
from sqlalchemy import func, select
from sqlalchemy.orm import Session


def _pol(db: Session) -> Politician:
    p = Politician(name="Crisis Demo")
    db.add(p)
    db.commit()
    db.refresh(p)
    return p


def test_threat_score_bounds_and_components(db_session: Session) -> None:
    pol = _pol(db_session)
    now = floor_to_hour_ist(now_ist())
    for i in range(20):
        db_session.add(
            Mention(
                politician_id=pol.id,
                platform="news" if i % 3 == 0 else "x",
                source_type="mention",
                platform_mention_id=f"cr-{i}",
                raw_text="worst corruption scandal",
                sentiment_label="negative",
                sentiment_score=-0.8,
                likes_count=1000 if i == 0 else 5,
                platform_ts=now - timedelta(hours=i % 12),
                processed=True,
            )
        )
    db_session.commit()

    ts = compute_threat_score(db_session, pol.id, window_hours=24)
    assert 0 <= ts.score <= 100
    assert set(ts.components) == {
        "virality",
        "reach",
        "media_coverage",
        "influencer_impact",
        "opposition_amplification",
    }
    assert all(0 <= v <= 100 for v in ts.components.values())
    assert ts.severity in {"calm", "watch", "elevated", "high", "critical"}
    assert ts.negative_mentions == 20

    out = threat_endpoint(pol.id, window_hours=24, db=db_session)
    assert out.score == ts.score


def test_spike_writes_alert_feed(db_session: Session) -> None:
    pol = _pol(db_session)
    now = floor_to_hour_ist(now_ist())
    # Burst of negatives in the current hour -> spike.
    for i in range(12):
        db_session.add(
            Mention(
                politician_id=pol.id,
                platform="fb",
                source_type="comment",
                platform_mention_id=f"spk-{i}",
                raw_text="worst service ever",
                sentiment_label="negative",
                sentiment_score=-0.7,
                platform_ts=now + timedelta(minutes=i),
                processed=True,
            )
        )
    db_session.commit()

    fcm = FakeFcmClient()
    result = detect_spike(db_session, fcm, pol.id, now)
    assert result.spiked and result.push_fired

    alert_count = db_session.execute(
        select(func.count(Alert.id)).where(Alert.politician_id == pol.id)
    ).scalar_one()
    assert alert_count == 1

    # Re-running doesn't duplicate the alert (dedupe).
    detect_spike(db_session, fcm, pol.id, now)
    again = db_session.execute(
        select(func.count(Alert.id)).where(Alert.politician_id == pol.id)
    ).scalar_one()
    assert again == 1

    feed = alerts_endpoint(pol.id, limit=20, db=db_session)
    assert len(feed.alerts) == 1
    assert feed.alerts[0].kind == "spike"
