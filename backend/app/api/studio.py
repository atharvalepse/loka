"""Studio (P6) API — AI Speech Writer, Manifesto, Townhall Simulator, Forecast.

The generative endpoints invoke the configured LLM grounded in the politician's
profile + tracked issues; the forecast is computed from our aggregates.
"""

from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.clients.llm import AnthropicLlmClient, OpenRouterLlmClient, get_llm_client
from app.core.timezone import now_ist
from app.database import get_db
from app.models.content_item import CHANNELS, KINDS, STATUSES, ContentItem
from app.models.politician import Politician
from app.schemas.studio import (
    ContentItemCreateIn,
    ContentItemOut,
    ContentItemUpdateIn,
    ForecastOut,
    ForecastPointOut,
    GeneratedOut,
    ManifestoIn,
    PlanGenerateIn,
    PlanOut,
    SpeechIn,
    TownhallIn,
)
from app.services import notify
from app.services.planner import generate_plan, list_plan
from app.services.studio import (
    forecast_sentiment,
    generate_manifesto,
    generate_speech,
    simulate_townhall,
    top_issues,
)

router = APIRouter(prefix="/api/studio", tags=["studio"])


def _require(db: Session, politician_id: int) -> Politician:
    pol = db.get(Politician, politician_id)
    if pol is None:
        raise HTTPException(status_code=404, detail="politician not found")
    return pol


def _model_name(llm: object) -> str:
    if isinstance(llm, AnthropicLlmClient):
        return "anthropic"
    if isinstance(llm, OpenRouterLlmClient):
        return "openrouter"
    return "fake"


@router.post("/{politician_id}/speech", response_model=GeneratedOut)
def speech(politician_id: int, body: SpeechIn, db: Session = Depends(get_db)) -> GeneratedOut:
    pol = _require(db, politician_id)
    issues = top_issues(db, pol.id)
    llm = get_llm_client()
    content = generate_speech(
        llm, pol, topic=body.topic, occasion=body.occasion, tone=body.tone, issues=issues
    )
    return GeneratedOut(
        politician_id=pol.id,
        kind="speech",
        content=content,
        grounded_on=issues,
        model_used=_model_name(llm),
        generated_at=now_ist().isoformat(),
    )


@router.post("/{politician_id}/manifesto", response_model=GeneratedOut)
def manifesto(politician_id: int, body: ManifestoIn, db: Session = Depends(get_db)) -> GeneratedOut:
    pol = _require(db, politician_id)
    issues = top_issues(db, pol.id)
    llm = get_llm_client()
    content = generate_manifesto(llm, pol, issues=issues)
    return GeneratedOut(
        politician_id=pol.id,
        kind="manifesto",
        content=content,
        grounded_on=issues,
        model_used=_model_name(llm),
        generated_at=now_ist().isoformat(),
    )


@router.post("/{politician_id}/townhall", response_model=GeneratedOut)
def townhall(politician_id: int, body: TownhallIn, db: Session = Depends(get_db)) -> GeneratedOut:
    pol = _require(db, politician_id)
    issues = top_issues(db, pol.id)
    llm = get_llm_client()
    content = simulate_townhall(llm, pol, statement=body.statement, issues=issues)
    return GeneratedOut(
        politician_id=pol.id,
        kind="townhall",
        content=content,
        grounded_on=issues,
        model_used=_model_name(llm),
        generated_at=now_ist().isoformat(),
    )


def _item_out(it: ContentItem) -> ContentItemOut:
    return ContentItemOut(
        id=it.id,
        scheduled_date=it.scheduled_date.isoformat(),
        channel=it.channel,
        kind=it.kind,
        topic=it.topic,
        title=it.title,
        body=it.body,
        best_time=it.best_time,
        status=it.status,
        campaign_id=it.campaign_id,
        approved_by=it.approved_by,
        published_at=it.published_at.isoformat() if it.published_at else None,
    )


@router.post("/{politician_id}/plan", response_model=PlanOut)
def make_plan(politician_id: int, body: PlanGenerateIn, db: Session = Depends(get_db)) -> PlanOut:
    """Generate an AI content calendar for up to 3 months, grounded in live issues."""
    _require(db, politician_id)
    llm = get_llm_client()
    items = generate_plan(db, llm, politician_id, weeks=body.weeks)
    return PlanOut(
        politician_id=politician_id,
        weeks=body.weeks,
        items=[_item_out(i) for i in items],
        generated_at=now_ist().isoformat(),
    )


@router.get("/{politician_id}/plan", response_model=PlanOut)
def get_plan(politician_id: int, db: Session = Depends(get_db)) -> PlanOut:
    """Return the saved content calendar (today onward)."""
    _require(db, politician_id)
    items = list_plan(db, politician_id)
    return PlanOut(
        politician_id=politician_id,
        weeks=0,
        items=[_item_out(i) for i in items],
        generated_at=now_ist().isoformat(),
    )


def _get_item(db: Session, politician_id: int, item_id: int) -> ContentItem:
    it = db.get(ContentItem, item_id)
    if it is None or it.politician_id != politician_id:
        raise HTTPException(status_code=404, detail="Content item not found.")
    return it


def _parse_date(raw: str) -> date:
    try:
        return date.fromisoformat(raw)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="scheduled_date must be YYYY-MM-DD.") from exc


@router.post("/{politician_id}/plan/items", response_model=ContentItemOut, status_code=201)
def create_item(
    politician_id: int, body: ContentItemCreateIn, db: Session = Depends(get_db)
) -> ContentItemOut:
    """Add a single item to the calendar (drafts start the approval workflow)."""
    _require(db, politician_id)
    if body.channel not in CHANNELS:
        raise HTTPException(status_code=422, detail="Unknown channel.")
    if body.kind not in KINDS:
        raise HTTPException(status_code=422, detail="Unknown kind.")
    if body.status not in STATUSES:
        raise HTTPException(status_code=422, detail="Unknown status.")
    it = ContentItem(
        politician_id=politician_id,
        scheduled_date=_parse_date(body.scheduled_date),
        channel=body.channel,
        kind=body.kind,
        topic=body.topic,
        title=body.title.strip(),
        body=body.body,
        best_time=body.best_time,
        status=body.status,
        campaign_id=body.campaign_id,
    )
    db.add(it)
    db.commit()
    db.refresh(it)
    return _item_out(it)


@router.patch("/{politician_id}/plan/items/{item_id}", response_model=ContentItemOut)
def update_item(
    politician_id: int, item_id: int, body: ContentItemUpdateIn, db: Session = Depends(get_db)
) -> ContentItemOut:
    """Edit / reschedule / move an item through the publishing workflow.

    Status transitions emit notifications: submitting for approval pings the
    approval queue; approving marks who approved; publishing stamps the time.
    """
    it = _get_item(db, politician_id, item_id)
    data = body.model_dump(exclude_none=True)
    if "channel" in data and data["channel"] not in CHANNELS:
        raise HTTPException(status_code=422, detail="Unknown channel.")
    if "scheduled_date" in data:
        data["scheduled_date"] = _parse_date(data["scheduled_date"])

    new_status = data.get("status")
    if new_status is not None:
        if new_status not in STATUSES:
            raise HTTPException(status_code=422, detail="Unknown status.")
        if new_status != it.status:
            if new_status == "pending_approval":
                notify.push(
                    db,
                    politician_id,
                    kind="approval",
                    title="Content awaiting approval",
                    body=f"“{it.title}” ({it.channel}) needs a sign-off.",
                    link="/content",
                )
            elif new_status == "planned" and it.status == "pending_approval":
                it.approved_by = "Demo Strategist"
            elif new_status == "done":
                it.published_at = now_ist()
                notify.push(
                    db,
                    politician_id,
                    kind="publishing",
                    title="Post published",
                    body=f"“{it.title}” went live on {it.channel}.",
                    link="/content",
                )
            elif new_status == "failed":
                notify.push(
                    db,
                    politician_id,
                    kind="publishing",
                    title="Publish failed",
                    body=f"“{it.title}” could not be published to {it.channel}.",
                    link="/content",
                )

    for field, value in data.items():
        setattr(it, field, value)
    db.commit()
    db.refresh(it)
    return _item_out(it)


@router.delete("/{politician_id}/plan/items/{item_id}")
def delete_item(politician_id: int, item_id: int, db: Session = Depends(get_db)) -> dict[str, bool]:
    it = _get_item(db, politician_id, item_id)
    db.delete(it)
    db.commit()
    return {"deleted": True}


@router.get("/{politician_id}/forecast", response_model=ForecastOut)
def forecast(politician_id: int, db: Session = Depends(get_db)) -> ForecastOut:
    """Predictive sentiment / election forecast (least-squares projection)."""
    pol = _require(db, politician_id)
    fc = forecast_sentiment(db, pol.id)
    return ForecastOut(
        politician_id=pol.id,
        points=[ForecastPointOut(day=p.day, score=p.score, kind=p.kind) for p in fc.points],
        slope_per_day=fc.slope_per_day,
        direction=fc.direction,
        projected_30d=fc.projected_30d,
        generated_at=now_ist().isoformat(),
    )
