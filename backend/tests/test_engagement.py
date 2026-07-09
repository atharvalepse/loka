"""P3 Engagement: classification + AI reply + inbox/reply endpoints."""

from __future__ import annotations

from datetime import timedelta

import pytest
from app.api.engagement import inbox, reply
from app.clients.llm import FakeLlmClient
from app.core.timezone import now_ist
from app.models.mention import Mention
from app.models.politician import Politician
from app.schemas.engagement import ReplyIn
from app.services.engagement import classify_message, generate_reply
from fastapi import HTTPException
from sqlalchemy.orm import Session


# ── unit (no DB) ─────────────────────────────────────────────────────────────
def test_classify_message() -> None:
    assert classify_message("worst roads, total corruption")[0] == "complaint"
    assert classify_message("thank you, great work sir")[0] == "praise"
    assert classify_message("you should build a new park")[0] == "suggestion"
    assert classify_message("please we need water urgently")[0] == "request"
    assert (
        classify_message("reporter here, need your comment for our channel")[0] == "media_inquiry"
    )
    assert classify_message("")[0] == "request"  # safe default


def test_generate_reply_uses_llm_then_fallback() -> None:
    out = generate_reply(
        FakeLlmClient(),
        "no water in our area for 3 days",
        category="complaint",
        tone="empathetic",
        politician_name="Demo Netaji",
    )
    assert len(out) > 20

    class _Empty:
        def complete(self, system: str, user: str, *, max_tokens: int = 600) -> str:
            return ""

    fb = generate_reply(
        _Empty(),
        "no water",
        category="complaint",
        tone="formal",
        politician_name="Demo Netaji",
    )
    assert "Demo Netaji" in fb  # fallback signs off with the name


# ── integration (DB; skips if Postgres down) ─────────────────────────────────
def _pol(db: Session) -> Politician:
    p = Politician(name="Inbox Demo", constituency="Pune")
    db.add(p)
    db.commit()
    db.refresh(p)
    return p


def test_inbox_classifies(db_session: Session) -> None:
    pol = _pol(db_session)
    now = now_ist()
    texts = ["worst roads here", "thank you great work", "please we need water"]
    for i, t in enumerate(texts):
        db_session.add(
            Mention(
                politician_id=pol.id,
                platform="ig",
                source_type="comment",
                platform_mention_id=f"inbox-{i}",
                raw_text=t,
                platform_ts=now - timedelta(hours=i),
                processed=True,
            )
        )
    db_session.commit()

    out = inbox(pol.id, window_hours=168, limit=50, db=db_session)
    assert len(out.items) == 3
    assert out.counts["complaint"] >= 1
    assert out.counts["praise"] >= 1


def test_reply_endpoint_for_mention(db_session: Session) -> None:
    pol = _pol(db_session)
    m = Mention(
        politician_id=pol.id,
        platform="ig",
        source_type="comment",
        platform_mention_id="reply-1",
        raw_text="no water for 3 days, pathetic",
        platform_ts=now_ist(),
        processed=True,
    )
    db_session.add(m)
    db_session.commit()
    db_session.refresh(m)

    out = reply(pol.id, ReplyIn(mention_id=m.id, tone="empathetic"), db=db_session)
    assert out.category == "complaint"
    assert out.tone == "empathetic"
    assert out.reply
    assert out.model_used == "fake"


def test_reply_requires_text_or_mention(db_session: Session) -> None:
    pol = _pol(db_session)
    with pytest.raises(HTTPException) as exc:
        reply(pol.id, ReplyIn(), db=db_session)
    assert exc.value.status_code == 422
