"""P6 Studio: speech / manifesto / townhall generation + sentiment forecast."""

from __future__ import annotations

from datetime import timedelta

from app.api.studio import forecast as forecast_endpoint
from app.api.studio import manifesto, speech, townhall
from app.clients.llm import FakeLlmClient
from app.core.timezone import floor_to_hour_ist, now_ist
from app.models.aggregate import Aggregate
from app.models.mention import Mention
from app.models.politician import Politician
from app.schemas.studio import ManifestoIn, SpeechIn, TownhallIn
from app.services.studio import forecast_sentiment, generate_speech, top_issues
from sqlalchemy.orm import Session


# ── unit (no DB) ─────────────────────────────────────────────────────────────
def test_generate_speech_fake() -> None:
    pol = Politician(name="Demo Netaji", constituency="Pune")
    out = generate_speech(
        FakeLlmClient(),
        pol,
        topic="water",
        occasion="ward meeting",
        tone="inspirational",
        issues=["water", "roads"],
    )
    assert len(out) > 50


# ── integration (DB; skips if Postgres down) ─────────────────────────────────
def _seed(db: Session) -> Politician:
    pol = Politician(name="Studio Demo", constituency="Pune")
    db.add(pol)
    db.commit()
    db.refresh(pol)
    now = floor_to_hour_ist(now_ist())
    # Rising daily sentiment for a clean upward forecast.
    for d in range(14):
        for h in (0, 12):
            db.add(
                Aggregate(
                    politician_id=pol.id,
                    bucket_hour=now - timedelta(days=d, hours=h),
                    sentiment_score=80 - d,  # older days lower => rising toward now
                    positive_count=5,
                    negative_count=1,
                    neutral_count=2,
                    top_topics=[],
                    is_spike=False,
                )
            )
    for i in range(6):
        db.add(
            Mention(
                politician_id=pol.id,
                platform="x",
                source_type="mention",
                platform_mention_id=f"st-{i}",
                raw_text="water and roads",
                topics=["water", "roads"],
                sentiment_label="neutral",
                platform_ts=now - timedelta(hours=i),
                processed=True,
            )
        )
    db.commit()
    return pol


def test_top_issues(db_session: Session) -> None:
    pol = _seed(db_session)
    issues = top_issues(db_session, pol.id)
    assert "water" in issues and "roads" in issues


def test_forecast_rising(db_session: Session) -> None:
    pol = _seed(db_session)
    fc = forecast_sentiment(db_session, pol.id, days_back=14, days_forward=7)
    assert any(p.kind == "history" for p in fc.points)
    assert any(p.kind == "forecast" for p in fc.points)
    assert fc.direction in {"rising", "falling", "flat"}
    # Sentiment was engineered to rise toward today.
    assert fc.slope_per_day > 0

    out = forecast_endpoint(pol.id, db=db_session)
    assert len(out.points) > 7


def test_generative_endpoints(db_session: Session) -> None:
    pol = _seed(db_session)
    sp = speech(pol.id, SpeechIn(topic="jobs", occasion="rally", tone="energetic"), db=db_session)
    assert sp.kind == "speech" and sp.content and sp.model_used == "fake"
    mf = manifesto(pol.id, ManifestoIn(), db=db_session)
    assert mf.kind == "manifesto" and mf.content
    th = townhall(pol.id, TownhallIn(statement="We will fix all roads in 90 days"), db=db_session)
    assert th.kind == "townhall" and th.content
    assert "water" in sp.grounded_on or "roads" in sp.grounded_on
