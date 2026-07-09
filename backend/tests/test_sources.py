"""P1 Pulse: extra public-source clients + ingestion (YouTube/Reddit/News)."""

from __future__ import annotations

from app.clients.public_sources import (
    FakePublicSourceClient,
    get_public_source_clients,
)
from app.config import Settings
from app.models.mention import Mention
from app.models.politician import Politician
from app.services.sources_ingest import ingest_all_public_sources, ingest_source
from sqlalchemy import func, select
from sqlalchemy.orm import Session


# ── unit (no DB) ─────────────────────────────────────────────────────────────
def test_fake_source_returns_platform_mentions() -> None:
    c = FakePublicSourceClient("youtube")
    rows = c.search("anything")
    assert rows and all(r.platform_id.startswith("youtube:") for r in rows)


def test_factory_demo_vs_real() -> None:
    demo = get_public_source_clients(
        Settings(use_fake_clients=True, enabled_public_sources="youtube,reddit,news")
    )
    assert {c.platform for c in demo} == {"youtube", "reddit", "news"}
    assert all(isinstance(c, FakePublicSourceClient) for c in demo)
    # Unknown sources are filtered out.
    filtered = get_public_source_clients(
        Settings(use_fake_clients=True, enabled_public_sources="youtube,tiktok")
    )
    assert {c.platform for c in filtered} == {"youtube"}


# ── integration (DB; skips if Postgres down) ─────────────────────────────────
def test_ingest_source_writes_and_dedupes(db_session: Session) -> None:
    pol = Politician(name="Sources Demo")
    db_session.add(pol)
    db_session.commit()
    db_session.refresh(pol)

    client = FakePublicSourceClient("reddit")
    first = ingest_source(db_session, client, pol.id, ["jobs"])
    second = ingest_source(db_session, client, pol.id, ["jobs"])  # same query -> dedupe
    assert first > 0
    assert second == 0
    total = db_session.execute(
        select(func.count(Mention.id)).where(
            Mention.politician_id == pol.id, Mention.platform == "reddit"
        )
    ).scalar_one()
    assert total == first


def test_ingest_all_public_sources(db_session: Session) -> None:
    pol = Politician(name="AllSources Demo")
    db_session.add(pol)
    db_session.commit()
    db_session.refresh(pol)

    clients = get_public_source_clients(
        Settings(use_fake_clients=True, enabled_public_sources="youtube,reddit,news")
    )
    written = ingest_all_public_sources(db_session, clients, pol.id, ["update"])
    assert written > 0
    platforms = {
        r[0]
        for r in db_session.execute(
            select(Mention.platform).where(Mention.politician_id == pol.id)
        ).all()
    }
    assert {"youtube", "reddit", "news"} <= platforms
