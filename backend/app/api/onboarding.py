"""Onboarding API — workspace setup wizard + getting-started checklist."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.auth_users import require_user
from app.database import get_db
from app.models.app_user import AppUser
from app.models.social_account import PLATFORMS
from app.services import audit
from app.services import onboarding as svc

router = APIRouter(prefix="/api/onboarding", tags=["onboarding"])


class SetupIn(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    constituency: str | None = Field(default=None, max_length=160)
    state: str | None = Field(default=None, max_length=80)
    # {"instagram": "handle", ...} — empty values are skipped.
    handles: dict[str, str] = Field(default_factory=dict)


class SetupOut(BaseModel):
    politician_id: int
    name: str
    connected: int


class StepOut(BaseModel):
    key: str
    label: str
    done: bool
    link: str


class StatusOut(BaseModel):
    politician_id: int | None
    steps: list[StepOut]
    done: int
    total: int
    pct: int


@router.get("/status", response_model=StatusOut)
def status(politician_id: int | None = None, db: Session = Depends(get_db)) -> StatusOut:
    return StatusOut(**svc.compute_status(db, politician_id))


@router.post("/setup", response_model=SetupOut, status_code=201)
def setup(
    body: SetupIn,
    request: Request,
    db: Session = Depends(get_db),
    user: AppUser | None = Depends(require_user),
) -> SetupOut:
    """Create a workspace: politician profile + connected handles (+ demo
    backfill so dashboards are populated immediately)."""
    unknown = [p for p in body.handles if p not in PLATFORMS]
    if unknown:
        raise HTTPException(status_code=422, detail=f"Unknown platform(s): {', '.join(unknown)}")
    pol = svc.setup_workspace(
        db,
        name=body.name,
        constituency=body.constituency,
        state=body.state,
        handles=body.handles,
    )
    audit.record(
        db,
        action="workspace.create",
        entity="politician",
        entity_id=pol.id,
        detail=body.name,
        user=user,
        request=request,
    )
    db.commit()
    connected = sum(1 for h in body.handles.values() if h.strip())
    return SetupOut(politician_id=pol.id, name=pol.name, connected=connected)
