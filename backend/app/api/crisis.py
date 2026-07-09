"""Crisis (P5) API — composite Threat Score + the realtime alerts feed.

Read-only over our own data. The alerts feed is what the dashboard polls for
near-realtime crisis awareness (SSE/WebSocket streaming is a future upgrade).
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.timezone import now_ist
from app.database import get_db
from app.models.alert import Alert
from app.models.politician import Politician
from app.schemas.crisis import AlertOut, AlertsOut, ThreatScoreOut
from app.services.crisis import compute_threat_score

router = APIRouter(prefix="/api/crisis", tags=["crisis"])


def _require(db: Session, politician_id: int) -> Politician:
    pol = db.get(Politician, politician_id)
    if pol is None:
        raise HTTPException(status_code=404, detail="politician not found")
    return pol


@router.get("/{politician_id}/threat-score", response_model=ThreatScoreOut)
def threat_score(
    politician_id: int,
    window_hours: int = Query(default=24, ge=1, le=168),
    db: Session = Depends(get_db),
) -> ThreatScoreOut:
    """Composite 0-100 crisis threat score with its component breakdown."""
    pol = _require(db, politician_id)
    ts = compute_threat_score(db, pol.id, window_hours)
    return ThreatScoreOut(
        politician_id=pol.id,
        score=ts.score,
        severity=ts.severity,
        components=ts.components,
        window_hours=ts.window_hours,
        negative_mentions=ts.negative_mentions,
        generated_at=now_ist().isoformat(),
    )


@router.get("/{politician_id}/alerts", response_model=AlertsOut)
def alerts(
    politician_id: int,
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> AlertsOut:
    """Recent alerts feed (spikes + crises), newest first."""
    pol = _require(db, politician_id)
    rows = (
        db.execute(
            select(Alert)
            .where(Alert.politician_id == pol.id)
            .order_by(Alert.created_at.desc())
            .limit(limit)
        )
        .scalars()
        .all()
    )
    return AlertsOut(
        politician_id=pol.id,
        alerts=[
            AlertOut(
                id=a.id,
                kind=a.kind,
                severity=a.severity,
                title=a.title,
                body=a.body,
                threat_score=a.threat_score,
                created_at=a.created_at.isoformat(),
            )
            for a in rows
        ],
        generated_at=now_ist().isoformat(),
    )
