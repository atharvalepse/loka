"""In-app notifications API."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.notification import Notification
from app.schemas.platform import MarkReadIn, NotificationOut, NotificationsPage

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


@router.get("/{politician_id}", response_model=NotificationsPage)
def list_notifications(
    politician_id: int,
    unread_only: bool = False,
    limit: int = 50,
    db: Session = Depends(get_db),
) -> NotificationsPage:
    q = select(Notification).where(Notification.politician_id == politician_id)
    if unread_only:
        q = q.where(Notification.read.is_(False))
    rows = list(
        db.execute(q.order_by(Notification.created_at.desc()).limit(min(limit, 200)))
        .scalars()
        .all()
    )
    unread = int(
        db.execute(
            select(func.count(Notification.id)).where(
                Notification.politician_id == politician_id, Notification.read.is_(False)
            )
        ).scalar_one()
    )
    return NotificationsPage(
        politician_id=politician_id,
        unread=unread,
        items=[NotificationOut.model_validate(n, from_attributes=True) for n in rows],
    )


@router.post("/{politician_id}/read", response_model=NotificationsPage)
def mark_read(
    politician_id: int, body: MarkReadIn, db: Session = Depends(get_db)
) -> NotificationsPage:
    q = (
        update(Notification)
        .where(Notification.politician_id == politician_id, Notification.read.is_(False))
        .values(read=True)
    )
    if body.ids:
        q = q.where(Notification.id.in_(body.ids))
    db.execute(q)
    db.commit()
    return list_notifications(politician_id, db=db)
