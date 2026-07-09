"""P2 War Room: grounded answer orchestration + LLM-JSON parsing + fallback."""

from __future__ import annotations

from datetime import timedelta

from app.api.warroom import ask
from app.clients.llm import FakeLlmClient
from app.core.timezone import floor_to_hour_ist, now_ist
from app.models.aggregate import Aggregate
from app.models.mention import Mention
from app.models.politician import Politician
from app.schemas.warroom import WarRoomAskIn
from app.services.warroom import _parse_llm, answer_question, build_context
from sqlalchemy.orm import Session


# ── unit: LLM JSON parsing + fallback (no DB) ────────────────────────────────
class _Ctx:
    """Minimal stand-in for WarRoomContext for parser tests."""

    data_points = 100
    current_sentiment = 55
    sentiment_delta = -5
    spike_count = 1
    top_topics = [("roads", 4)]
    negative_cities = [("Pune", 3)]
    misinfo_flagged = False


def test_parse_llm_valid_json() -> None:
    raw = '{"explanation": "Mood is slipping.", "recommendations": ["act now"], "confidence": 0.7}'
    explanation, recos, conf = _parse_llm(raw, _Ctx())  # type: ignore[arg-type]
    assert explanation == "Mood is slipping."
    assert recos == ["act now"]
    assert conf == 0.7


def test_parse_llm_garbage_falls_back() -> None:
    explanation, recos, conf = _parse_llm("not json at all", _Ctx())  # type: ignore[arg-type]
    assert explanation and recos  # deterministic fallback populated
    assert 0.0 <= conf <= 1.0


def test_parse_llm_clamps_bad_confidence() -> None:
    raw = '{"explanation": "x", "recommendations": [], "confidence": 9.9}'
    _, recos, conf = _parse_llm(raw, _Ctx())  # type: ignore[arg-type]
    assert 0.0 <= conf <= 1.0  # out-of-range confidence replaced by heuristic
    assert recos  # empty recos replaced by fallback


def test_fake_llm_warroom_returns_json() -> None:
    out = FakeLlmClient().complete("You are an AI Chief Political Strategist", "q")
    assert '"recommendations"' in out and '"explanation"' in out


# ── integration (DB; skips if Postgres down) ─────────────────────────────────
def _seed(db: Session) -> Politician:
    pol = Politician(name="WarRoom Demo")
    db.add(pol)
    db.commit()
    db.refresh(pol)
    now = floor_to_hour_ist(now_ist())
    for h in range(6):
        db.add(
            Aggregate(
                politician_id=pol.id,
                bucket_hour=now - timedelta(hours=h),
                sentiment_score=50 - h,
                positive_count=3,
                negative_count=4 if h == 0 else 1,
                neutral_count=2,
                top_topics=[],
                is_spike=(h == 0),
            )
        )
    for i in range(5):
        db.add(
            Mention(
                politician_id=pol.id,
                platform="x",
                source_type="mention",
                platform_mention_id=f"wr-{i}",
                raw_text="worst roads in Pune, angry",
                sentiment_label="negative",
                emotion="angry",
                topics=["roads"],
                inferred_city="Pune",
                platform_ts=now - timedelta(hours=i),
                processed=True,
            )
        )
    db.commit()
    return pol


def test_build_context_grounded(db_session: Session) -> None:
    pol = _seed(db_session)
    ctx = build_context(db_session, pol.id, window_hours=168)
    assert ctx.spike_count == 1
    assert ("roads", 5) in ctx.top_topics
    assert ("Pune", 5) in ctx.negative_cities
    assert ("angry", 5) in ctx.top_emotions


def test_answer_question_demo(db_session: Session) -> None:
    pol = _seed(db_session)
    out = answer_question(db_session, FakeLlmClient(), pol.id, "Why are people angry?", 168)
    assert out["model_used"] == "fake"
    assert out["explanation"]
    assert out["recommendations"]
    assert 0.0 <= out["confidence"] <= 1.0
    # Evidence is grounded in real data.
    labels = {e["label"] for e in out["evidence"]}
    assert "Sentiment" in labels and "Top issues" in labels


def test_ask_endpoint_404_unknown_politician(db_session: Session) -> None:
    import pytest
    from fastapi import HTTPException

    with pytest.raises(HTTPException) as exc:
        ask(999999, WarRoomAskIn(question="hi"), db=db_session)
    assert exc.value.status_code == 404
