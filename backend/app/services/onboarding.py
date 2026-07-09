"""User onboarding — workspace setup + the getting-started checklist.

``setup_workspace`` creates the politician, links the provided social handles
and (in demo mode) backfills a light synthetic history so every dashboard is
alive from the first minute — an empty first-run is the worst onboarding.
``compute_status`` derives the checklist from real data (stateless: finishing
a step anywhere flips it here automatically).
"""

from __future__ import annotations

import random
from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.logging import get_logger
from app.core.timezone import floor_to_hour_ist, now_ist
from app.models.app_user import AppUser
from app.models.campaign import Campaign
from app.models.content_item import ContentItem
from app.models.mention import Mention
from app.models.politician import Politician
from app.models.post_metric import PostMetric
from app.models.social_account import SocialAccount
from app.services import connections
from app.services.aggregate import upsert_aggregate
from app.services.sentiment_reactions import classify_comment

log = get_logger("services.onboarding")

# Starter vocabulary for demo backfill (generic civic themes).
_POS = [
    "great work on the new roads",
    "water supply has improved, thank you",
    "proud of the jobs initiative",
    "well done on the school upgrades",
]
_NEG = [
    "worst traffic situation, nothing done",
    "power cuts every day, please act",
    "garbage collection has failed us",
]
_NEU = [
    "when is the next public meeting",
    "any update on the metro project",
    "please visit our ward soon",
]


def setup_workspace(
    db: Session,
    *,
    name: str,
    constituency: str | None,
    state: str | None,
    handles: dict[str, str],
) -> Politician:
    """Create the politician, connect handles, and backfill demo history."""
    pol = Politician(
        name=name.strip(),
        constituency=(constituency or "").strip() or None,
        state=(state or "").strip() or None,
        x_handle=(handles.get("x") or "").strip() or None,
    )
    db.add(pol)
    db.flush()

    for platform, handle in handles.items():
        if not handle.strip():
            continue
        try:
            connections.connect(db, pol.id, platform, handle)
        except ValueError:
            # Unknown platform / duplicate — skip rather than fail setup.
            log.warning("onboarding_connect_skipped", platform=platform)

    if get_settings().use_fake_clients:
        _backfill_history(db, pol.id)

    db.commit()
    db.refresh(pol)
    log.info("workspace_created", politician_id=pol.id)
    return pol


def _backfill_history(db: Session, politician_id: int, days: int = 3) -> None:
    """Light synthetic history (demo mode) so first paint has real charts."""
    rng = random.Random(politician_id * 7919)  # deterministic per workspace
    now = floor_to_hour_ist(now_ist())
    buckets = []
    for h in range(days * 24, 0, -3):
        bucket = now - timedelta(hours=h)
        buckets.append(bucket)
        db.add(
            PostMetric(
                politician_id=politician_id,
                platform="ig" if h % 2 == 0 else "fb",
                post_id=f"onb_post_{politician_id}_{h}",
                reach=rng.randint(1500, 25000),
                impressions=rng.randint(2000, 40000),
                likes=rng.randint(80, 2500),
                comments_count=rng.randint(3, 12),
                shares=rng.randint(0, 400),
                saves=rng.randint(0, 200),
                react_like=rng.randint(80, 1500),
                react_love=rng.randint(10, 700),
                captured_at=bucket,
            )
        )
        for j in range(rng.randint(3, 7)):
            roll = rng.random()
            text = (
                _NEG[rng.randrange(len(_NEG))]
                if roll < 0.15
                else (
                    _NEU[rng.randrange(len(_NEU))]
                    if roll < 0.45
                    else _POS[rng.randrange(len(_POS))]
                )
            )
            score, label = classify_comment(text)
            db.add(
                Mention(
                    politician_id=politician_id,
                    platform="ig",
                    source_type="comment",
                    platform_mention_id=f"onb_{politician_id}_{h}_{j}",
                    raw_text=text,
                    language="en",
                    sentiment_score=score,
                    sentiment_label=label,
                    topics=[],
                    likes_count=rng.randint(0, 25),
                    platform_ts=bucket + timedelta(minutes=j * 5),
                    processed=True,
                )
            )
    db.flush()
    for bucket in buckets:
        upsert_aggregate(db, politician_id, bucket)


def compute_status(db: Session, politician_id: int | None) -> dict:
    """Getting-started checklist derived entirely from live data."""

    def count(model, *where) -> int:  # type: ignore[no-untyped-def]
        return int(db.execute(select(func.count(model.id)).where(*where)).scalar_one())

    has_workspace = politician_id is not None and db.get(Politician, politician_id) is not None
    pid = politician_id if has_workspace else -1

    users = count(AppUser)
    owner = db.execute(select(AppUser).where(AppUser.email == "demo@loka.app")).scalar_one_or_none()
    profile_done = any(
        u is not None and u.full_name and (u.bio or u.company)
        for u in ([owner] if owner else db.execute(select(AppUser)).scalars().all())
    )

    steps = [
        {
            "key": "workspace",
            "label": "Create your workspace",
            "done": has_workspace,
            "link": "/welcome",
        },
        {
            "key": "connections",
            "label": "Connect a social account",
            "done": count(SocialAccount, SocialAccount.politician_id == pid) > 0,
            "link": "/connections",
        },
        {
            "key": "listening",
            "label": "Start listening (first mentions in)",
            "done": count(Mention, Mention.politician_id == pid) > 0,
            "link": "/sentiment",
        },
        {
            "key": "plan",
            "label": "Generate a content plan",
            "done": count(ContentItem, ContentItem.politician_id == pid) > 0,
            "link": "/content",
        },
        {
            "key": "campaign",
            "label": "Create your first campaign",
            "done": count(Campaign, Campaign.politician_id == pid) > 0,
            "link": "/campaigns",
        },
        {
            "key": "profile",
            "label": "Complete your profile",
            "done": profile_done,
            "link": "/settings",
        },
        {
            "key": "team",
            "label": "Invite a teammate",
            "done": users > 1,
            "link": "/settings",
        },
    ]
    done = sum(1 for s in steps if s["done"])
    return {
        "politician_id": politician_id,
        "steps": steps,
        "done": done,
        "total": len(steps),
        "pct": round(100 * done / len(steps)),
    }
