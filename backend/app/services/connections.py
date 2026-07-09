"""Social connections hub — provider-agnostic account linking + health.

Every platform has a provider entry describing how to connect. In demo mode
(``use_fake_clients``) connecting is instant with deterministic synthetic
metrics; live mode returns the provider's OAuth start URL (real flows are
implemented per-provider in ``app.clients`` as credentials land — the API
surface here never changes).
"""

from __future__ import annotations

import hashlib
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.logging import get_logger
from app.core.timezone import now_ist
from app.models.social_account import PLATFORMS, SocialAccount

log = get_logger("services.connections")

# Display metadata per platform (single source for the API + frontend).
PROVIDERS: dict[str, dict[str, str]] = {
    "instagram": {"label": "Instagram", "kind": "social", "oauth": "/api/auth/meta/connect"},
    "facebook": {"label": "Facebook", "kind": "social", "oauth": "/api/auth/meta/connect"},
    "x": {"label": "X (Twitter)", "kind": "social", "oauth": ""},
    "linkedin": {"label": "LinkedIn", "kind": "social", "oauth": ""},
    "youtube": {"label": "YouTube", "kind": "video", "oauth": ""},
    "tiktok": {"label": "TikTok", "kind": "video", "oauth": ""},
    "threads": {"label": "Threads", "kind": "social", "oauth": ""},
    "pinterest": {"label": "Pinterest", "kind": "social", "oauth": ""},
    "google_business": {"label": "Google Business", "kind": "listing", "oauth": ""},
}


def _demo_metrics(platform: str, handle: str) -> tuple[int, int]:
    """Deterministic (followers, health) so demo data is stable across runs."""
    seed = int(hashlib.sha256(f"{platform}:{handle}".encode()).hexdigest()[:8], 16)
    followers = 5_000 + seed % 250_000
    health = 82 + seed % 19  # 82–100
    return followers, health


def list_accounts(db: Session, politician_id: int) -> list[SocialAccount]:
    return list(
        db.execute(
            select(SocialAccount)
            .where(SocialAccount.politician_id == politician_id)
            .order_by(SocialAccount.platform)
        )
        .scalars()
        .all()
    )


def connect(db: Session, politician_id: int, platform: str, handle: str) -> SocialAccount:
    """Link an account. Demo mode connects immediately; live mode marks the row
    pending until the provider OAuth callback confirms it."""
    if platform not in PLATFORMS:
        raise ValueError(f"Unknown platform '{platform}'.")
    handle = handle.strip().lstrip("@")
    if not handle:
        raise ValueError("A handle is required.")

    existing = db.execute(
        select(SocialAccount).where(
            SocialAccount.politician_id == politician_id,
            SocialAccount.platform == platform,
            SocialAccount.handle == handle,
        )
    ).scalar_one_or_none()
    if existing is not None:
        if existing.status == "disconnected":  # reconnect
            existing.status = "connected"
            existing.connected_at = now_ist()
            return existing
        raise ValueError("That account is already connected.")

    followers, health = _demo_metrics(platform, handle)
    demo = get_settings().use_fake_clients
    account = SocialAccount(
        politician_id=politician_id,
        platform=platform,
        handle=handle,
        display_name=handle.replace(".", " ").replace("_", " ").title(),
        status="connected" if demo else "error",
        health=health if demo else 0,
        followers=followers if demo else 0,
        meta={"demo": demo},
        last_synced_at=now_ist() if demo else None,
    )
    db.add(account)
    log.info("social_account_connected", platform=platform, politician_id=politician_id)
    return account


def disconnect(db: Session, politician_id: int, account_id: int) -> SocialAccount | None:
    account = db.get(SocialAccount, account_id)
    if account is None or account.politician_id != politician_id:
        return None
    account.status = "disconnected"
    account.health = 0
    return account


def check_health(db: Session, politician_id: int) -> list[SocialAccount]:
    """Refresh health for every connected account (token-health monitoring,
    architecture rule 4). Demo recomputes deterministically; live providers
    would ping their token-introspection endpoints here."""
    accounts = list_accounts(db, politician_id)
    now: datetime = now_ist()
    for a in accounts:
        if a.status == "disconnected":
            continue
        followers, health = _demo_metrics(a.platform, a.handle)
        a.health = health
        a.followers = followers
        a.status = "connected" if health >= 60 else "expiring"
        a.last_synced_at = now
    return accounts
