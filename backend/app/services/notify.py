"""In-app notification writer + email stub.

``push`` writes a Notification row (the bell + notifications page read these).
Email delivery is a provider slot: in demo mode it logs; wiring Resend/SES
later means implementing ``EmailClient`` in app.clients without touching call
sites (architecture rule: every external integration has a mockable client).
"""

from __future__ import annotations

from sqlalchemy.orm import Session

from app.core.logging import get_logger
from app.models.notification import Notification

log = get_logger("services.notify")


def push(
    db: Session,
    politician_id: int,
    *,
    kind: str,
    title: str,
    body: str | None = None,
    link: str | None = None,
    user_id: int | None = None,
) -> Notification:
    """Create one in-app notification row (caller commits)."""
    n = Notification(
        politician_id=politician_id,
        user_id=user_id,
        kind=kind,
        title=title[:200],
        body=body,
        link=link,
    )
    db.add(n)
    return n


def send_email_stub(to: str, subject: str, body: str) -> None:
    """Email provider slot — logs in demo mode, never raises."""
    log.info("email_stub", to=to, subject=subject, size=len(body))
