"""Campaign planner API — CRUD + tasks + computed analytics."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.campaign import CAMPAIGN_STATUSES, TASK_STATUSES, Campaign, CampaignTask
from app.schemas.platform import (
    CampaignAnalyticsOut,
    CampaignDetailOut,
    CampaignIn,
    CampaignOut,
    CampaignTaskIn,
    CampaignTaskOut,
    CampaignTaskUpdateIn,
)
from app.services import audit
from app.services.campaigns import compute_analytics

router = APIRouter(prefix="/api/campaigns", tags=["campaigns"])


def _get(db: Session, politician_id: int, campaign_id: int) -> Campaign:
    c = db.get(Campaign, campaign_id)
    if c is None or c.politician_id != politician_id:
        raise HTTPException(status_code=404, detail="Campaign not found.")
    return c


def _campaign_out(c: Campaign) -> CampaignOut:
    return CampaignOut.model_validate(c, from_attributes=True)


def _detail(db: Session, c: Campaign) -> CampaignDetailOut:
    tasks = list(
        db.execute(
            select(CampaignTask)
            .where(CampaignTask.campaign_id == c.id)
            .order_by(CampaignTask.due_date.nulls_last(), CampaignTask.id)
        )
        .scalars()
        .all()
    )
    return CampaignDetailOut(
        **_campaign_out(c).model_dump(),
        tasks=[CampaignTaskOut.model_validate(t, from_attributes=True) for t in tasks],
        analytics=CampaignAnalyticsOut(**compute_analytics(db, c)),
    )


@router.get("/{politician_id}", response_model=list[CampaignDetailOut])
def list_campaigns(politician_id: int, db: Session = Depends(get_db)) -> list[CampaignDetailOut]:
    rows = list(
        db.execute(
            select(Campaign)
            .where(Campaign.politician_id == politician_id)
            .order_by(Campaign.start_date.desc())
        )
        .scalars()
        .all()
    )
    return [_detail(db, c) for c in rows]


@router.post("/{politician_id}", response_model=CampaignDetailOut, status_code=201)
def create_campaign(
    politician_id: int, body: CampaignIn, request: Request, db: Session = Depends(get_db)
) -> CampaignDetailOut:
    _validate(body)
    c = Campaign(politician_id=politician_id, **body.model_dump())
    db.add(c)
    audit.record(db, action="campaign.create", entity="campaign", detail=body.name, request=request)
    db.commit()
    db.refresh(c)
    return _detail(db, c)


@router.put("/{politician_id}/{campaign_id}", response_model=CampaignDetailOut)
def update_campaign(
    politician_id: int,
    campaign_id: int,
    body: CampaignIn,
    request: Request,
    db: Session = Depends(get_db),
) -> CampaignDetailOut:
    _validate(body)
    c = _get(db, politician_id, campaign_id)
    for field, value in body.model_dump().items():
        setattr(c, field, value)
    audit.record(db, action="campaign.update", entity="campaign", entity_id=c.id, request=request)
    db.commit()
    db.refresh(c)
    return _detail(db, c)


@router.delete("/{politician_id}/{campaign_id}")
def delete_campaign(
    politician_id: int, campaign_id: int, request: Request, db: Session = Depends(get_db)
) -> dict[str, bool]:
    c = _get(db, politician_id, campaign_id)
    db.delete(c)
    audit.record(
        db, action="campaign.delete", entity="campaign", entity_id=campaign_id, request=request
    )
    db.commit()
    return {"deleted": True}


def _validate(body: CampaignIn) -> None:
    if body.end_date < body.start_date:
        raise HTTPException(status_code=422, detail="End date must be on/after the start date.")
    if body.status not in CAMPAIGN_STATUSES:
        raise HTTPException(status_code=422, detail="Unknown campaign status.")


# ── Tasks ────────────────────────────────────────────────────────────────────
@router.post(
    "/{politician_id}/{campaign_id}/tasks", response_model=CampaignTaskOut, status_code=201
)
def add_task(
    politician_id: int,
    campaign_id: int,
    body: CampaignTaskIn,
    db: Session = Depends(get_db),
) -> CampaignTask:
    c = _get(db, politician_id, campaign_id)
    t = CampaignTask(campaign_id=c.id, **body.model_dump())
    db.add(t)
    db.commit()
    db.refresh(t)
    return t


@router.put("/{politician_id}/{campaign_id}/tasks/{task_id}", response_model=CampaignTaskOut)
def update_task(
    politician_id: int,
    campaign_id: int,
    task_id: int,
    body: CampaignTaskUpdateIn,
    db: Session = Depends(get_db),
) -> CampaignTask:
    _get(db, politician_id, campaign_id)
    t = db.get(CampaignTask, task_id)
    if t is None or t.campaign_id != campaign_id:
        raise HTTPException(status_code=404, detail="Task not found.")
    if body.status is not None and body.status not in TASK_STATUSES:
        raise HTTPException(status_code=422, detail="Unknown task status.")
    for field, value in body.model_dump(exclude_none=True).items():
        setattr(t, field, value)
    db.commit()
    db.refresh(t)
    return t


@router.delete("/{politician_id}/{campaign_id}/tasks/{task_id}")
def delete_task(
    politician_id: int, campaign_id: int, task_id: int, db: Session = Depends(get_db)
) -> dict[str, bool]:
    _get(db, politician_id, campaign_id)
    t = db.get(CampaignTask, task_id)
    if t is None or t.campaign_id != campaign_id:
        raise HTTPException(status_code=404, detail="Task not found.")
    db.delete(t)
    db.commit()
    return {"deleted": True}
