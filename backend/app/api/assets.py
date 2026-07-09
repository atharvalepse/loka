"""Asset library API — uploads, AI generation, organisation."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.asset import ASSET_KINDS, Asset
from app.schemas.platform import AssetGenerateIn, AssetOut, AssetUpdateIn, AssetUploadIn
from app.services import audit
from app.services.assets import UploadError, generate_ai_image, save_base64

router = APIRouter(prefix="/api/assets", tags=["assets"])


@router.get("/{politician_id}", response_model=list[AssetOut])
def list_assets(
    politician_id: int,
    search: str = "",
    tag: str = "",
    collection: str = "",
    favorites: bool = False,
    archived: bool = False,
    db: Session = Depends(get_db),
) -> list[Asset]:
    q = select(Asset).where(Asset.politician_id == politician_id, Asset.archived.is_(archived))
    if favorites:
        q = q.where(Asset.favorite.is_(True))
    if collection:
        q = q.where(Asset.collection == collection)
    if tag:
        q = q.where(Asset.tags.op("?")(tag))
    if search.strip():
        q = q.where(Asset.title.ilike(f"%{search.strip()}%"))
    return list(db.execute(q.order_by(Asset.created_at.desc()).limit(200)).scalars().all())


@router.post("/{politician_id}", response_model=AssetOut, status_code=201)
def upload_asset(
    politician_id: int, body: AssetUploadIn, request: Request, db: Session = Depends(get_db)
) -> Asset:
    if body.kind not in ASSET_KINDS:
        raise HTTPException(status_code=422, detail="Unknown asset kind.")
    try:
        url, mime, size = save_base64(body.data_b64)
    except UploadError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    asset = Asset(
        politician_id=politician_id,
        kind=body.kind,
        title=body.title.strip(),
        url=url,
        mime=mime,
        size_bytes=size,
        tags=[t.strip().lower() for t in body.tags if t.strip()],
        collection=(body.collection or "").strip() or None,
    )
    db.add(asset)
    audit.record(db, action="asset.upload", entity="asset", detail=body.title, request=request)
    db.commit()
    db.refresh(asset)
    return asset


@router.post("/{politician_id}/generate", response_model=AssetOut, status_code=201)
def generate_asset(
    politician_id: int, body: AssetGenerateIn, request: Request, db: Session = Depends(get_db)
) -> Asset:
    url, mime, size = generate_ai_image(body.prompt)
    asset = Asset(
        politician_id=politician_id,
        kind="ai_image",
        title=body.prompt.strip()[:200],
        url=url,
        mime=mime,
        size_bytes=size,
        tags=["ai-generated"],
        collection=(body.collection or "").strip() or None,
        meta={"prompt": body.prompt},
    )
    db.add(asset)
    audit.record(
        db, action="asset.generate", entity="asset", detail=body.prompt[:120], request=request
    )
    db.commit()
    db.refresh(asset)
    return asset


@router.put("/{politician_id}/{asset_id}", response_model=AssetOut)
def update_asset(
    politician_id: int, asset_id: int, body: AssetUpdateIn, db: Session = Depends(get_db)
) -> Asset:
    asset = db.get(Asset, asset_id)
    if asset is None or asset.politician_id != politician_id:
        raise HTTPException(status_code=404, detail="Asset not found.")
    data = body.model_dump(exclude_none=True)
    if "tags" in data:
        data["tags"] = [t.strip().lower() for t in data["tags"] if t.strip()]
    if "collection" in data:
        data["collection"] = data["collection"].strip() or None
    for field, value in data.items():
        setattr(asset, field, value)
    db.commit()
    db.refresh(asset)
    return asset


@router.delete("/{politician_id}/{asset_id}")
def delete_asset(
    politician_id: int, asset_id: int, request: Request, db: Session = Depends(get_db)
) -> dict[str, bool]:
    asset = db.get(Asset, asset_id)
    if asset is None or asset.politician_id != politician_id:
        raise HTTPException(status_code=404, detail="Asset not found.")
    db.delete(asset)
    audit.record(db, action="asset.delete", entity="asset", entity_id=asset_id, request=request)
    db.commit()
    return {"deleted": True}
