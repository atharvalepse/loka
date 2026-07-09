"""Intelligence (P4) API — media intelligence, election readiness, opposition.

All read-only over our own pre-computed data (architecture rule 1).
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.timezone import now_ist
from app.database import get_db
from app.models.politician import Politician
from app.schemas.intelligence import (
    ContenderOut,
    ElectionOut,
    MediaOut,
    OppositionOut,
    SegmentOut,
    SourceStatOut,
)
from app.services.intelligence import (
    election_readiness,
    media_intelligence,
    voter_segments,
)
from app.services.opposition import opposition_landscape

router = APIRouter(prefix="/api/intelligence", tags=["intelligence"])


def _require(db: Session, politician_id: int) -> Politician:
    pol = db.get(Politician, politician_id)
    if pol is None:
        raise HTTPException(status_code=404, detail="politician not found")
    return pol


@router.get("/{politician_id}/media", response_model=MediaOut)
def media(
    politician_id: int,
    window_hours: int = Query(default=168, ge=1, le=720),
    db: Session = Depends(get_db),
) -> MediaOut:
    """Share of voice + sentiment by source/platform."""
    pol = _require(db, politician_id)
    mi = media_intelligence(db, pol.id, window_hours)
    return MediaOut(
        politician_id=pol.id,
        window_hours=mi.window_hours,
        total=mi.total,
        sources=[SourceStatOut(**s.__dict__) for s in mi.sources],
        generated_at=now_ist().isoformat(),
    )


@router.get("/{politician_id}/election", response_model=ElectionOut)
def election(
    politician_id: int,
    window_hours: int = Query(default=336, ge=24, le=2160),
    db: Session = Depends(get_db),
) -> ElectionOut:
    """Election-readiness score + voter-segment estimate."""
    pol = _require(db, politician_id)
    er = election_readiness(db, pol.id, window_hours)
    segs = voter_segments(db, pol.id, window_hours)
    return ElectionOut(
        politician_id=pol.id,
        support_score=er.support_score,
        momentum_score=er.momentum_score,
        win_probability=er.win_probability,
        confidence_low=er.confidence_low,
        confidence_high=er.confidence_high,
        data_points=er.data_points,
        support_breakdown=er.support_breakdown,
        voter_segments=[
            SegmentOut(segment=s, mentions=int(v["mentions"]), negative_pct=v["negative_pct"])
            for s, v in segs.items()
        ],
        generated_at=now_ist().isoformat(),
    )


@router.get("/{politician_id}/opposition", response_model=OppositionOut)
def opposition(
    politician_id: int,
    window_hours: int = Query(default=168, ge=1, le=720),
    db: Session = Depends(get_db),
) -> OppositionOut:
    """Share-of-voice landscape vs tracked competitors."""
    pol = _require(db, politician_id)
    contenders = opposition_landscape(db, pol.id, pol.name, window_hours)
    return OppositionOut(
        politician_id=pol.id,
        window_hours=window_hours,
        contenders=[ContenderOut(**c.__dict__) for c in contenders],
        generated_at=now_ist().isoformat(),
    )
