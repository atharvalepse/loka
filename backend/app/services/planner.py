"""Content calendar planner (P6): AI-generated schedule for up to 3 months.

Scheduling is deterministic and channel-aware (cadence, best-times); the copy for
each slot is written by the LLM in one batched call (grounded in the politician's
top issues) with a template fallback so it always produces a usable plan offline.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.clients.llm import LlmClient
from app.core.logging import get_logger
from app.core.timezone import now_ist
from app.models.content_item import ContentItem
from app.models.politician import Politician
from app.services.studio import top_issues

log = get_logger("services.planner")

MAX_WEEKS = 13  # ~3 months

# Weekly cadence: (weekday 0=Mon, channel, kind, best-time-to-post).
_SLOTS: list[tuple[int, str, str, str]] = [
    (0, "instagram", "post", "6:30 PM"),
    (2, "x", "post", "8:30 AM"),
    (3, "field_visit", "visit", "10:00 AM"),
    (5, "facebook", "post", "1:00 PM"),
]

_CHANNEL_VERB = {
    "instagram": "Post on Instagram about",
    "facebook": "Share on Facebook about",
    "x": "Tweet about",
    "field_visit": "Ground visit focused on",
    "press": "Press note on",
}


@dataclass
class Slot:
    on: date
    channel: str
    kind: str
    topic: str
    best_time: str


def _build_slots(start: date, weeks: int, issues: list[str]) -> list[Slot]:
    topics = issues or ["development", "jobs", "civic services"]
    slots: list[Slot] = []
    idx = 0
    for w in range(weeks):
        monday = start + timedelta(days=(7 - start.weekday()) % 7 + w * 7)
        for wd, channel, kind, best in _SLOTS:
            on = monday + timedelta(days=wd)
            slots.append(
                Slot(
                    on=on,
                    channel=channel,
                    kind=kind,
                    topic=topics[idx % len(topics)],
                    best_time=best,
                )
            )
            idx += 1
    return slots


def _captions(llm: LlmClient, pol: Politician, slots: list[Slot]) -> list[dict[str, str]]:
    """One batched LLM call → a title + body per slot. Template fallback on failure."""
    brief = [
        {"i": i, "channel": s.channel, "kind": s.kind, "topic": s.topic}
        for i, s in enumerate(slots)
    ]
    system = (
        f"You are a campaign content planner for {pol.name}, an Indian politician"
        f"{' of ' + pol.constituency if pol.constituency else ''}. For each scheduled slot, "
        "write a short punchy TITLE (max 8 words) and a 1-2 sentence BODY (caption / talking "
        "points) appropriate to the channel and the topic. Be specific and credible, not generic. "
        "Respond with STRICT JSON: an array of objects "
        '{"i": <index>, "title": "...", "body": "..."} covering every index, and nothing else.'
    )
    raw = llm.complete(system, json.dumps(brief), max_tokens=min(3000, 120 + 60 * len(slots)))
    out: list[dict[str, str]] = [{} for _ in slots]
    try:
        start, end = raw.find("["), raw.rfind("]")
        if start != -1 and end != -1:
            for obj in json.loads(raw[start : end + 1]):
                i = int(obj.get("i", -1))
                if 0 <= i < len(slots):
                    out[i] = {
                        "title": str(obj.get("title", "")).strip(),
                        "body": str(obj.get("body", "")).strip(),
                    }
    except (ValueError, TypeError):
        log.warning("planner_caption_parse_failed")
    # Fill any gaps with templates.
    for i, s in enumerate(slots):
        if not out[i].get("title"):
            verb = _CHANNEL_VERB.get(s.channel, "Engage on")
            out[i] = {
                "title": f"{s.topic.title()} update",
                "body": f"{verb} {s.topic}: share concrete progress and next steps with residents.",
            }
    return out


def generate_plan(
    db: Session, llm: LlmClient, politician_id: int, *, weeks: int = 12
) -> list[ContentItem]:
    """Generate (and persist) a fresh content calendar. Replaces any future plan."""
    weeks = max(1, min(weeks, MAX_WEEKS))
    pol = db.get(Politician, politician_id)
    if pol is None:
        return []
    issues = top_issues(db, politician_id)
    start = now_ist().date()

    # Clear existing future plan so regenerating doesn't pile up.
    db.query(ContentItem).filter(
        ContentItem.politician_id == politician_id, ContentItem.scheduled_date >= start
    ).delete(synchronize_session=False)

    slots = _build_slots(start, weeks, issues)
    captions = _captions(llm, pol, slots)
    items: list[ContentItem] = []
    for s, cap in zip(slots, captions, strict=False):
        item = ContentItem(
            politician_id=politician_id,
            scheduled_date=s.on,
            channel=s.channel,
            kind=s.kind,
            topic=s.topic,
            title=cap["title"][:200],
            body=cap["body"],
            best_time=s.best_time,
            status="planned",
        )
        db.add(item)
        items.append(item)
    db.commit()
    log.info("content_plan_generated", politician_id=politician_id, items=len(items), weeks=weeks)
    return items


def list_plan(db: Session, politician_id: int) -> list[ContentItem]:
    """Plan items from 30 days back (published history) onward, ordered by date."""
    start = now_ist().date() - timedelta(days=30)
    return list(
        db.execute(
            select(ContentItem)
            .where(
                ContentItem.politician_id == politician_id,
                ContentItem.scheduled_date >= start,
            )
            .order_by(ContentItem.scheduled_date.asc(), ContentItem.id.asc())
        )
        .scalars()
        .all()
    )
