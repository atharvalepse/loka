"""Executive analytics API — one bundled read for the Analytics page."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.clients.llm import get_llm_client
from app.core.timezone import now_ist
from app.database import get_db
from app.schemas.platform import BestTimesOut, ExecutiveOut, ExecutiveSummaryOut
from app.services.ai_brief import generate_daily_brief
from app.services.analytics import best_posting_times, executive_summary

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


@router.get("/{politician_id}/executive", response_model=ExecutiveOut)
def executive(
    politician_id: int,
    window_hours: int = Query(default=168, ge=24, le=2160),
    db: Session = Depends(get_db),
) -> ExecutiveOut:
    summary = executive_summary(db, politician_id, window_hours=window_hours)
    best = best_posting_times(db, politician_id)
    brief = generate_daily_brief(db, get_llm_client(), politician_id)
    return ExecutiveOut(
        politician_id=politician_id,
        window_hours=window_hours,
        summary=ExecutiveSummaryOut(**summary),
        best_times=BestTimesOut(**best),
        recommendations=list(brief.actions or []),
        generated_at=now_ist(),
    )
