"""Ingest extra public sources (YouTube/Reddit/News) into the unified mentions
table. One generic path keyed by ``client.platform``; idempotent via
platform_mention_id like every other ingestion route."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.clients.public_sources import PublicSourceClient
from app.core.logging import get_logger
from app.models.mention import Mention
from app.services.sentiment_reactions import classify_comment

log = get_logger("services.sources_ingest")


def ingest_source(
    db: Session, client: PublicSourceClient, politician_id: int, queries: list[str]
) -> int:
    """Pull mentions from one public source; write new ones. Returns count written."""
    if not queries:
        return 0
    platform = client.platform
    existing = {
        r[0]
        for r in db.execute(
            select(Mention.platform_mention_id).where(
                Mention.politician_id == politician_id,
                Mention.platform == platform,
                Mention.platform_mention_id.is_not(None),
            )
        ).all()
    }
    written = 0
    for query in queries:
        for pm in client.search(query):
            if pm.platform_id in existing:
                continue
            existing.add(pm.platform_id)
            score, label = classify_comment(pm.text)  # provisional; NLP batch refines
            db.add(
                Mention(
                    politician_id=politician_id,
                    platform=platform,
                    source_type="mention",
                    platform_mention_id=pm.platform_id,
                    raw_text=pm.text,
                    language="und",
                    sentiment_score=score,
                    sentiment_label=label,
                    topics=[],
                    likes_count=pm.likes,
                    platform_ts=pm.created_at,
                    processed=False,
                )
            )
            written += 1
    db.commit()
    log.info("sources_ingest_done", politician_id=politician_id, platform=platform, written=written)
    return written


def ingest_all_public_sources(
    db: Session,
    clients: list[PublicSourceClient],
    politician_id: int,
    queries: list[str],
) -> int:
    """Run every configured public-source client; return total mentions written."""
    return sum(ingest_source(db, c, politician_id, queries) for c in clients)
