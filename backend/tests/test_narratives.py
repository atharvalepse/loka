"""P1 Pulse: narrative detection (pure core + DB endpoint)."""

from __future__ import annotations

from datetime import timedelta

from app.api.pulse import narratives as narratives_endpoint
from app.core.timezone import now_ist
from app.models.mention import Mention
from app.models.politician import Politician
from app.services.narratives import build_narratives, detect_narratives
from sqlalchemy.orm import Session


# ── unit: pure core (no DB) ──────────────────────────────────────────────────
def test_build_narratives_emerging_negative() -> None:
    now = now_ist()
    midpoint = now - timedelta(hours=84)  # 7-day window split
    # 5 negative "water" mentions, all recent -> emerging negative narrative.
    items = [("water", "negative", now - timedelta(hours=h)) for h in range(5)]
    # "roads" appears only twice -> below MIN_NARRATIVE_VOLUME, dropped.
    items += [("roads", "neutral", now - timedelta(hours=1)) for _ in range(2)]
    out = build_narratives(items, midpoint)
    assert len(out) == 1
    n = out[0]
    assert n.topic == "water"
    assert n.polarity == "negative"
    assert n.status == "emerging"
    assert n.mentions == 5
    assert n.negative_pct == 100.0


def test_build_narratives_steady_and_polarity() -> None:
    now = now_ist()
    midpoint = now - timedelta(hours=84)
    # 2 older + 2 recent positive -> steady, positive.
    items = [
        ("jobs", "positive", now - timedelta(hours=120)),
        ("jobs", "positive", now - timedelta(hours=110)),
        ("jobs", "positive", now - timedelta(hours=10)),
        ("jobs", "neutral", now - timedelta(hours=5)),
    ]
    out = build_narratives(items, midpoint)
    assert len(out) == 1
    assert out[0].status == "steady"
    assert out[0].polarity == "positive"
    assert out[0].momentum == 1.0


# ── integration (DB; skips if Postgres down) ─────────────────────────────────
def test_detect_narratives_db(db_session: Session) -> None:
    pol = Politician(name="Narrative Demo")
    db_session.add(pol)
    db_session.commit()
    db_session.refresh(pol)
    now = now_ist()
    for i in range(4):
        db_session.add(
            Mention(
                politician_id=pol.id,
                platform="x",
                source_type="mention",
                platform_mention_id=f"nar-{i}",
                raw_text="corruption in water supply",
                sentiment_label="negative",
                topics=["water", "corruption"],
                platform_ts=now - timedelta(hours=i),
                processed=True,
            )
        )
    db_session.commit()

    found = detect_narratives(db_session, pol.id, window_hours=168)
    topics = {n.topic for n in found}
    assert "water" in topics and "corruption" in topics
    water = next(n for n in found if n.topic == "water")
    assert water.polarity == "negative"
    assert water.sample_texts  # a representative quote attached

    out = narratives_endpoint(pol.id, window_hours=168, db=db_session)
    assert out.politician_id == pol.id
    assert len(out.narratives) >= 2
