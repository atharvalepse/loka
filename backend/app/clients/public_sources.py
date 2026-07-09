"""Additional public-listening sources (P1 / Pulse): YouTube, Reddit, News.

These widen LOKA's social-listening beyond IG/FB/X. Each implements the same
``PublicSourceClient`` protocol and lands in the unified ``mentions`` table with
its own ``platform`` tag. Demo/offline mode uses deterministic Fake clients so
the pipeline runs with no API keys; real clients are stubs to be wired when keys
are configured (architecture rule 3: a missing key degrades, never crashes).
"""

from __future__ import annotations

import hashlib
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Protocol

from app.config import Settings, get_settings
from app.core.timezone import now_ist

# Supported extra source platforms (kept within the mentions.platform width).
PUBLIC_SOURCE_PLATFORMS = ("youtube", "reddit", "news")


@dataclass
class PublicMention:
    platform_id: str
    text: str
    author: str
    created_at: datetime
    likes: int


class PublicSourceClient(Protocol):
    platform: str

    def search(self, query: str) -> list[PublicMention]: ...


# Deterministic sample text per source so the demo feels source-appropriate.
_FAKE_SAMPLES: dict[str, tuple[str, ...]] = {
    "youtube": (
        "Great speech on the new road project, proud of our MLA",
        "Why is there still no water supply? worst situation",
        "Watched the rally livestream, hopeful about the jobs promise",
    ),
    "reddit": (
        "Honest question: has anyone seen improvement in local healthcare?",
        "Power cuts again in our area, fed up with the electricity board",
        "Traffic near the market is a nightmare, needs urgent attention",
    ),
    "news": (
        "Local daily: corporator announces water pipeline upgrade for the ward",
        "Editorial criticises slow pace of road repairs after monsoon",
        "Report: new primary health centre inaugurated, residents hopeful",
    ),
}


class FakePublicSourceClient:
    """Deterministic offline source. Returns a few platform-flavoured mentions."""

    def __init__(self, platform: str) -> None:
        self.platform = platform
        self._samples = _FAKE_SAMPLES.get(platform, ("sample public mention",))

    def search(self, query: str) -> list[PublicMention]:
        base = now_ist()
        out: list[PublicMention] = []
        for i, text in enumerate(self._samples):
            # Stable id keyed by platform+query+index so re-runs dedupe cleanly.
            # Use a real digest, not builtin hash() (which is per-process randomized
            # and would re-insert the same demo chatter on every worker restart).
            digest = hashlib.sha1(f"{self.platform}:{query}:{i}".encode()).hexdigest()[:10]
            pid = f"{self.platform}:{digest}"
            out.append(
                PublicMention(
                    platform_id=pid,
                    text=text,
                    author=f"{self.platform}_user_{i}",
                    created_at=base - timedelta(minutes=i * 7),
                    likes=(i + 1) * 3,
                )
            )
        return out


class StubPublicSourceClient:
    """Real source not wired yet — returns nothing (degrades gracefully)."""

    def __init__(self, platform: str) -> None:
        self.platform = platform

    def search(self, query: str) -> list[PublicMention]:
        return []


def get_public_source_clients(settings: Settings | None = None) -> list[PublicSourceClient]:
    """Build a client per enabled source. Fake in demo mode, stub otherwise."""
    settings = settings or get_settings()
    enabled = [
        s.strip()
        for s in settings.enabled_public_sources.split(",")
        if s.strip() in PUBLIC_SOURCE_PLATFORMS
    ]
    if settings.use_fake_clients:
        return [FakePublicSourceClient(p) for p in enabled]
    return [StubPublicSourceClient(p) for p in enabled]
