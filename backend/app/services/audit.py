"""Audit trail writer — one call from any mutating endpoint.

Never raises: an audit failure must not break the user's action (it is logged).
"""

from __future__ import annotations

from fastapi import Request
from sqlalchemy.orm import Session

from app.core.logging import get_logger
from app.models.app_user import AppUser
from app.models.audit_log import AuditLog

log = get_logger("services.audit")


def record(
    db: Session,
    *,
    action: str,
    entity: str | None = None,
    entity_id: int | str | None = None,
    detail: str | None = None,
    user: AppUser | None = None,
    request: Request | None = None,
) -> None:
    """Append an audit row (commits with the caller's transaction on flush)."""
    try:
        db.add(
            AuditLog(
                user_id=user.id if user else None,
                actor=(user.email if user else "demo"),
                action=action,
                entity=entity,
                entity_id=str(entity_id) if entity_id is not None else None,
                detail=detail,
                ip=(request.client.host if request and request.client else None),
            )
        )
    except Exception:  # pragma: no cover — best-effort by design
        log.warning("audit_write_failed", action=action)
