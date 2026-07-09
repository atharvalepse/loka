"""Social connections hub API."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.social_account import SocialAccount
from app.schemas.platform import ConnectIn, ProviderOut, SocialAccountOut
from app.services import audit
from app.services import connections as svc

router = APIRouter(prefix="/api/connections", tags=["connections"])


def _out(a: SocialAccount) -> SocialAccountOut:
    return SocialAccountOut(
        id=a.id,
        platform=a.platform,
        handle=a.handle,
        display_name=a.display_name,
        status=a.status,
        health=a.health,
        followers=a.followers,
        connected_at=a.connected_at,
        last_synced_at=a.last_synced_at,
    )


@router.get("/providers", response_model=list[ProviderOut])
def providers() -> list[ProviderOut]:
    return [
        ProviderOut(platform=key, label=meta["label"], kind=meta["kind"], oauth=meta["oauth"])
        for key, meta in svc.PROVIDERS.items()
    ]


@router.get("/{politician_id}", response_model=list[SocialAccountOut])
def list_accounts(politician_id: int, db: Session = Depends(get_db)) -> list[SocialAccountOut]:
    return [_out(a) for a in svc.list_accounts(db, politician_id)]


@router.post("/{politician_id}", response_model=SocialAccountOut, status_code=201)
def connect(
    politician_id: int, body: ConnectIn, request: Request, db: Session = Depends(get_db)
) -> SocialAccountOut:
    try:
        account = svc.connect(db, politician_id, body.platform, body.handle)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    audit.record(
        db,
        action="connection.connect",
        entity="social_account",
        detail=f"{body.platform}:@{body.handle}",
        request=request,
    )
    db.commit()
    db.refresh(account)
    return _out(account)


@router.delete("/{politician_id}/{account_id}", response_model=SocialAccountOut)
def disconnect(
    politician_id: int, account_id: int, request: Request, db: Session = Depends(get_db)
) -> SocialAccountOut:
    account = svc.disconnect(db, politician_id, account_id)
    if account is None:
        raise HTTPException(status_code=404, detail="Account not found.")
    audit.record(
        db,
        action="connection.disconnect",
        entity="social_account",
        entity_id=account_id,
        request=request,
    )
    db.commit()
    db.refresh(account)
    return _out(account)


@router.post("/{politician_id}/health-check", response_model=list[SocialAccountOut])
def health_check(politician_id: int, db: Session = Depends(get_db)) -> list[SocialAccountOut]:
    accounts = svc.check_health(db, politician_id)
    db.commit()
    return [_out(a) for a in accounts]
