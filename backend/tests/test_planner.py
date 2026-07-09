"""P6 Content planner: AI calendar generation + listing."""

from __future__ import annotations

from datetime import timedelta

from app.api.studio import get_plan, make_plan
from app.clients.llm import FakeLlmClient
from app.core.timezone import now_ist
from app.models.content_item import CHANNELS, ContentItem
from app.models.mention import Mention
from app.models.politician import Politician
from app.schemas.studio import PlanGenerateIn
from app.services.planner import generate_plan, list_plan
from sqlalchemy.orm import Session


def _pol(db: Session) -> Politician:
    p = Politician(name="Planner Demo", constituency="Pune")
    db.add(p)
    db.commit()
    db.refresh(p)
    now = now_ist()
    for i in range(6):
        db.add(
            Mention(
                politician_id=p.id,
                platform="x",
                source_type="mention",
                platform_mention_id=f"pl-{i}",
                raw_text="water and roads",
                topics=["water", "roads"],
                sentiment_label="neutral",
                platform_ts=now - timedelta(hours=i),
                processed=True,
            )
        )
    db.commit()
    return p


def test_generate_plan_shape(db_session: Session) -> None:
    pol = _pol(db_session)
    items = generate_plan(db_session, FakeLlmClient(), pol.id, weeks=4)
    # 4 slots/week * 4 weeks.
    assert len(items) == 16
    start = now_ist().date()
    for it in items:
        assert it.scheduled_date >= start
        assert it.channel in CHANNELS
        assert it.title
        assert it.best_time
    # Grounded in tracked issues.
    assert any(it.topic in ("water", "roads") for it in items)


def test_generate_replaces_future_plan(db_session: Session) -> None:
    pol = _pol(db_session)
    first = generate_plan(db_session, FakeLlmClient(), pol.id, weeks=3)
    second = generate_plan(db_session, FakeLlmClient(), pol.id, weeks=3)
    total = db_session.query(ContentItem).filter_by(politician_id=pol.id).count()
    assert total == len(second)  # old future plan cleared, not doubled
    assert len(first) == len(second)


def test_weeks_capped(db_session: Session) -> None:
    pol = _pol(db_session)
    items = generate_plan(db_session, FakeLlmClient(), pol.id, weeks=99)
    assert len(items) == 13 * 4  # capped at 13 weeks


def test_plan_endpoints(db_session: Session) -> None:
    pol = _pol(db_session)
    out = make_plan(pol.id, PlanGenerateIn(weeks=2), db=db_session)
    assert len(out.items) == 8
    listed = get_plan(pol.id, db=db_session)
    assert len(listed.items) == 8
    assert list_plan(db_session, pol.id)
