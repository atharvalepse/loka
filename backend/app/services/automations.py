"""Automation engine — named AI recipes on a cadence.

A recipe is a pure function ``(db, politician_id, config) -> str summary``.
``run_automation`` wraps execution with run-row bookkeeping + a notification;
``run_due`` is called by Celery beat and executes whatever cadence has elapsed.
Every recipe grounds on LOKA's own data and uses the configured LLM client —
no external calls beyond the provider abstraction.
"""

from __future__ import annotations

from collections.abc import Callable
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.clients.llm import get_llm_client
from app.core.logging import get_logger
from app.core.timezone import now_ist
from app.models.automation import Automation, AutomationRun
from app.services import notify
from app.services.engagement import classify_message, generate_reply
from app.services.intelligence import election_readiness
from app.services.planner import generate_plan
from app.services.studio import forecast_sentiment

log = get_logger("services.automations")

_CADENCE = {
    "daily": timedelta(days=1),
    "weekly": timedelta(days=7),
    "monthly": timedelta(days=30),
}


# ── Recipes ──────────────────────────────────────────────────────────────────
def _weekly_content(db: Session, politician_id: int, config: dict) -> str:
    weeks = max(1, min(4, int(config.get("weeks", 1))))
    plan = generate_plan(db, get_llm_client(), politician_id, weeks=weeks)
    return f"Generated {len(plan)} content items for the next {weeks} week(s)."


def _analytics_report(db: Session, politician_id: int, config: dict) -> str:
    election = election_readiness(db, politician_id)
    forecast = forecast_sentiment(db, politician_id)
    summary = (
        f"Win probability {election.win_probability}% "
        f"(support {election.support_score}, momentum {election.momentum_score}). "
        f"Sentiment trend {forecast.direction}, 30-day projection "
        f"{forecast.projected_30d}/100."
    )
    notify.push(
        db,
        politician_id,
        kind="report",
        title="Automated analytics report",
        body=summary,
        link="/analytics",
    )
    notify.send_email_stub("team@loka.demo", "LOKA analytics report", summary)
    return summary


def _reply_suggestions(db: Session, politician_id: int, config: dict) -> str:
    """Draft replies for the newest inbox complaints."""
    from app.models.mention import Mention  # local import to avoid cycles
    from app.models.politician import Politician

    pol = db.get(Politician, politician_id)
    if pol is None:
        return "No such politician."
    rows = list(
        db.execute(
            select(Mention)
            .where(Mention.politician_id == politician_id, Mention.raw_text.isnot(None))
            .order_by(Mention.platform_ts.desc())
            .limit(int(config.get("count", 5)))
        )
        .scalars()
        .all()
    )
    llm = get_llm_client()
    drafted = 0
    for m in rows:
        category, _conf = classify_message(m.raw_text or "")
        if category != "complaint":
            continue
        reply = generate_reply(
            llm,
            m.raw_text or "",
            category=category,
            tone="empathetic",
            politician_name=pol.name,
            constituency=pol.constituency,
        )
        notify.push(
            db,
            politician_id,
            kind="approval",
            title="AI reply suggestion ready",
            body=f"Re: “{(m.raw_text or '')[:80]}” — {reply[:120]}",
            link="/inbox",
        )
        drafted += 1
    return f"Drafted {drafted} reply suggestion(s) for recent complaints."


RECIPES: dict[str, tuple[str, Callable[[Session, int, dict], str]]] = {
    "weekly_content": ("Auto-generate weekly content plan", _weekly_content),
    "analytics_report": ("Auto analytics + email report", _analytics_report),
    "reply_suggestions": ("Auto-draft replies to complaints", _reply_suggestions),
}


# ── Execution ────────────────────────────────────────────────────────────────
def run_automation(db: Session, automation: Automation) -> AutomationRun:
    """Execute one automation now; always writes a run row and never raises."""
    entry = RECIPES.get(automation.kind)
    if entry is None:
        run = AutomationRun(
            automation_id=automation.id,
            status="error",
            detail=f"Unknown recipe '{automation.kind}'.",
        )
        db.add(run)
        return run
    _, fn = entry
    try:
        detail = fn(db, automation.politician_id, automation.config or {})
        run = AutomationRun(automation_id=automation.id, status="success", detail=detail)
        log.info("automation_ran", kind=automation.kind, politician_id=automation.politician_id)
    except Exception as exc:  # graceful degradation (rule 3)
        run = AutomationRun(automation_id=automation.id, status="error", detail=str(exc)[:500])
        log.warning("automation_failed", kind=automation.kind, error=str(exc))
    automation.last_run_at = now_ist()
    db.add(run)
    return run


def run_due(db: Session) -> int:
    """Run every enabled automation whose cadence has elapsed. Returns count."""
    now = now_ist()
    ran = 0
    automations = list(
        db.execute(select(Automation).where(Automation.enabled.is_(True))).scalars().all()
    )
    for a in automations:
        if a.schedule == "manual":
            continue
        due = a.last_run_at is None or (now - a.last_run_at) >= _CADENCE.get(
            a.schedule, timedelta(days=7)
        )
        if due:
            run_automation(db, a)
            ran += 1
    if ran:
        db.commit()
    return ran
