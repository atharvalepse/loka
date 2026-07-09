"""Automation workflows API."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.automation import SCHEDULES, Automation, AutomationRun
from app.schemas.platform import (
    AutomationIn,
    AutomationOut,
    AutomationRunOut,
    AutomationUpdateIn,
    RecipeOut,
)
from app.services import audit
from app.services.automations import RECIPES, run_automation

router = APIRouter(prefix="/api/automations", tags=["automations"])


def _out(db: Session, a: Automation) -> AutomationOut:
    runs = list(
        db.execute(
            select(AutomationRun)
            .where(AutomationRun.automation_id == a.id)
            .order_by(AutomationRun.created_at.desc())
            .limit(5)
        )
        .scalars()
        .all()
    )
    return AutomationOut(
        id=a.id,
        kind=a.kind,
        name=a.name,
        schedule=a.schedule,
        enabled=a.enabled,
        config=dict(a.config or {}),
        last_run_at=a.last_run_at,
        last_runs=[AutomationRunOut.model_validate(r, from_attributes=True) for r in runs],
    )


@router.get("/recipes", response_model=list[RecipeOut])
def recipes() -> list[RecipeOut]:
    return [RecipeOut(kind=kind, label=label) for kind, (label, _fn) in RECIPES.items()]


@router.get("/{politician_id}", response_model=list[AutomationOut])
def list_automations(politician_id: int, db: Session = Depends(get_db)) -> list[AutomationOut]:
    rows = list(
        db.execute(
            select(Automation)
            .where(Automation.politician_id == politician_id)
            .order_by(Automation.created_at)
        )
        .scalars()
        .all()
    )
    return [_out(db, a) for a in rows]


@router.post("/{politician_id}", response_model=AutomationOut, status_code=201)
def create_automation(
    politician_id: int, body: AutomationIn, request: Request, db: Session = Depends(get_db)
) -> AutomationOut:
    entry = RECIPES.get(body.kind)
    if entry is None:
        raise HTTPException(status_code=422, detail="Unknown recipe.")
    if body.schedule not in SCHEDULES:
        raise HTTPException(status_code=422, detail="Unknown schedule.")
    a = Automation(
        politician_id=politician_id,
        kind=body.kind,
        name=(body.name or entry[0]).strip(),
        schedule=body.schedule,
        config=body.config,
    )
    db.add(a)
    audit.record(
        db, action="automation.create", entity="automation", detail=body.kind, request=request
    )
    db.commit()
    db.refresh(a)
    return _out(db, a)


@router.put("/{politician_id}/{automation_id}", response_model=AutomationOut)
def update_automation(
    politician_id: int,
    automation_id: int,
    body: AutomationUpdateIn,
    db: Session = Depends(get_db),
) -> AutomationOut:
    a = db.get(Automation, automation_id)
    if a is None or a.politician_id != politician_id:
        raise HTTPException(status_code=404, detail="Automation not found.")
    if body.schedule is not None and body.schedule not in SCHEDULES:
        raise HTTPException(status_code=422, detail="Unknown schedule.")
    for field, value in body.model_dump(exclude_none=True).items():
        setattr(a, field, value)
    db.commit()
    db.refresh(a)
    return _out(db, a)


@router.delete("/{politician_id}/{automation_id}")
def delete_automation(
    politician_id: int, automation_id: int, request: Request, db: Session = Depends(get_db)
) -> dict[str, bool]:
    a = db.get(Automation, automation_id)
    if a is None or a.politician_id != politician_id:
        raise HTTPException(status_code=404, detail="Automation not found.")
    db.delete(a)
    audit.record(
        db,
        action="automation.delete",
        entity="automation",
        entity_id=automation_id,
        request=request,
    )
    db.commit()
    return {"deleted": True}


@router.post("/{politician_id}/{automation_id}/run", response_model=AutomationOut)
def run_now(
    politician_id: int, automation_id: int, request: Request, db: Session = Depends(get_db)
) -> AutomationOut:
    a = db.get(Automation, automation_id)
    if a is None or a.politician_id != politician_id:
        raise HTTPException(status_code=404, detail="Automation not found.")
    run_automation(db, a)
    audit.record(db, action="automation.run", entity="automation", entity_id=a.id, request=request)
    db.commit()
    return _out(db, a)
