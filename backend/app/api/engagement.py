"""Engagement (P3) API — Citizen Inbox + AI Reply Generator.

The inbox classifies recent public text mentions on read (no new table). The
reply generator is the second LLM-backed endpoint (after War Room); it reasons
only over the supplied message + the politician's own profile.
"""

from __future__ import annotations

from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.clients.llm import AnthropicLlmClient, OpenRouterLlmClient, get_llm_client
from app.core.timezone import now_ist
from app.database import get_db
from app.models.mention import Mention
from app.models.politician import Politician
from app.schemas.engagement import InboxItem, InboxOut, ReplyIn, ReplyOut
from app.services.engagement import CATEGORIES, classify_message, generate_reply

router = APIRouter(prefix="/api/engagement", tags=["engagement"])


def _require(db: Session, politician_id: int) -> Politician:
    pol = db.get(Politician, politician_id)
    if pol is None:
        raise HTTPException(status_code=404, detail="politician not found")
    return pol


@router.get("/{politician_id}/inbox", response_model=InboxOut)
def inbox(
    politician_id: int,
    window_hours: int = Query(default=168, ge=1, le=720),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
) -> InboxOut:
    """Recent citizen messages, classified into actionable categories."""
    pol = _require(db, politician_id)
    cutoff = now_ist() - timedelta(hours=window_hours)
    rows = (
        db.execute(
            select(Mention)
            .where(
                Mention.politician_id == pol.id,
                Mention.raw_text.is_not(None),
                Mention.source_type.in_(("comment", "mention")),
                Mention.platform_ts >= cutoff,
            )
            .order_by(Mention.platform_ts.desc().nullslast())
            .limit(limit)
        )
        .scalars()
        .all()
    )

    counts: dict[str, int] = {c: 0 for c in CATEGORIES}
    items: list[InboxItem] = []
    for m in rows:
        category, confidence = classify_message(m.raw_text or "")
        counts[category] += 1
        items.append(
            InboxItem(
                mention_id=m.id,
                text=(m.raw_text or "")[:280],
                category=category,
                confidence=confidence,
                sentiment_label=m.sentiment_label,
                platform=m.platform,
                platform_ts=m.platform_ts.isoformat() if m.platform_ts else None,
            )
        )
    return InboxOut(
        politician_id=pol.id, counts=counts, items=items, generated_at=now_ist().isoformat()
    )


@router.post("/{politician_id}/reply", response_model=ReplyOut)
def reply(politician_id: int, body: ReplyIn, db: Session = Depends(get_db)) -> ReplyOut:
    """Draft a personalised, tone-aware reply to a citizen message."""
    pol = _require(db, politician_id)

    text = body.text
    if text is None and body.mention_id is not None:
        m = db.get(Mention, body.mention_id)
        if m is None or m.politician_id != pol.id:
            raise HTTPException(status_code=404, detail="mention not found")
        text = m.raw_text
    if not text:
        raise HTTPException(status_code=422, detail="Provide text or a valid mention_id.")

    category = body.category or classify_message(text)[0]
    llm = get_llm_client()
    drafted = generate_reply(
        llm,
        text,
        category=category,
        tone=body.tone,
        politician_name=pol.name,
        constituency=pol.constituency,
    )
    model = (
        "anthropic"
        if isinstance(llm, AnthropicLlmClient)
        else "openrouter" if isinstance(llm, OpenRouterLlmClient) else "fake"
    )
    return ReplyOut(
        politician_id=pol.id,
        category=category,
        tone=body.tone,
        reply=drafted,
        model_used=model,
        generated_at=now_ist().isoformat(),
    )
