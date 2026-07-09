"""War Room (flagship) — conversational political intelligence.

Answers a strategist's free-text question by retrieving a briefing from our OWN
pre-computed data (aggregates, mentions, emotions, geo, crises, misinfo) — never
an external API (architecture rule 1) — and asking the configured LLM to reason
over it as an AI Chief Political Strategist.

The answer is always *grounded*: ``evidence`` is built deterministically from the
data, so even when the LLM is unavailable (or in demo/Fake mode) the response
stays factual. The LLM supplies the natural-language synthesis + recommendations.
"""

from __future__ import annotations

import json
from collections import Counter
from dataclasses import dataclass, field
from datetime import timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.clients.llm import AnthropicLlmClient, LlmClient, OpenRouterLlmClient
from app.core.logging import get_logger
from app.core.timezone import floor_to_hour_ist, now_ist
from app.models.aggregate import Aggregate
from app.models.mention import Mention
from app.services.emotion import EMOTIONS
from app.services.misinfo import detect_misinformation

log = get_logger("services.warroom")

_SYSTEM_PROMPT = (
    "You are LOKA, an AI Chief Political Strategist for an Indian politician. "
    "You are given a structured intelligence briefing computed from real public "
    "monitoring data (sentiment, emotions, top issues, geography, crisis spikes, "
    "recent public voice). Answer the user's question concisely and strategically, "
    "grounded ONLY in the briefing — never invent facts or numbers. "
    "Respond with STRICT JSON and nothing else: "
    '{"explanation": "<2-4 sentence strategic read>", '
    '"recommendations": ["<action>", "..."], '
    '"confidence": <0..1 number reflecting how much data supports the answer>}.'
)


@dataclass
class WarRoomContext:
    window_hours: int
    data_points: int
    current_sentiment: int | None
    sentiment_delta: int | None
    spike_count: int
    positive: int
    negative: int
    neutral: int
    top_topics: list[tuple[str, int]] = field(default_factory=list)
    top_emotions: list[tuple[str, int]] = field(default_factory=list)
    negative_cities: list[tuple[str, int]] = field(default_factory=list)
    dm_count: int = 0
    misinfo_flagged: bool = False
    misinfo_volume: int = 0
    negative_samples: list[str] = field(default_factory=list)


def build_context(db: Session, politician_id: int, window_hours: int) -> WarRoomContext:
    """Assemble the strategist briefing from pre-computed DB data only."""
    now = floor_to_hour_ist(now_ist())
    since = now - timedelta(hours=window_hours)

    aggs = (
        db.execute(
            select(Aggregate)
            .where(Aggregate.politician_id == politician_id, Aggregate.bucket_hour >= since)
            .order_by(Aggregate.bucket_hour.asc())
        )
        .scalars()
        .all()
    )
    current_sentiment = aggs[-1].sentiment_score if aggs else None
    sentiment_delta = (
        (aggs[-1].sentiment_score - aggs[0].sentiment_score) if len(aggs) >= 2 else None
    )
    spike_count = sum(1 for a in aggs if a.is_spike)
    positive = sum(a.positive_count for a in aggs)
    negative = sum(a.negative_count for a in aggs)
    neutral = sum(a.neutral_count for a in aggs)

    # Bounded fetch of recent mentions for topics / emotions / geo / samples.
    mentions = (
        db.execute(
            select(Mention)
            .where(Mention.politician_id == politician_id, Mention.platform_ts >= since)
            .order_by(Mention.platform_ts.desc().nullslast())
            .limit(500)
        )
        .scalars()
        .all()
    )

    topic_counts: Counter[str] = Counter()
    emotion_counts: Counter[str] = Counter()
    neg_city_counts: Counter[str] = Counter()
    negative_samples: list[str] = []
    for m in mentions:
        for t in m.topics or []:
            topic_counts[t] += 1
        if m.emotion in EMOTIONS:
            emotion_counts[m.emotion] += 1
        if m.sentiment_label == "negative":
            if m.inferred_city:
                neg_city_counts[m.inferred_city] += 1
            if m.raw_text and len(negative_samples) < 5:
                negative_samples.append(m.raw_text[:200])

    dm_count = int(
        db.execute(
            select(func.count(Mention.id)).where(
                Mention.politician_id == politician_id,
                Mention.source_type == "dm_meta",
                Mention.platform_ts >= since,
            )
        ).scalar_one()
    )
    misinfo = detect_misinformation(db, politician_id, hours=min(window_hours, 168))

    return WarRoomContext(
        window_hours=window_hours,
        data_points=len(mentions),
        current_sentiment=current_sentiment,
        sentiment_delta=sentiment_delta,
        spike_count=spike_count,
        positive=positive,
        negative=negative,
        neutral=neutral,
        top_topics=topic_counts.most_common(5),
        top_emotions=emotion_counts.most_common(3),
        negative_cities=neg_city_counts.most_common(5),
        dm_count=dm_count,
        misinfo_flagged=misinfo.flagged,
        misinfo_volume=misinfo.claim_volume,
        negative_samples=negative_samples,
    )


def _evidence(ctx: WarRoomContext) -> list[dict[str, str]]:
    """Grounded facts (the answer's citations), built straight from the data."""
    ev: list[dict[str, str]] = []
    if ctx.current_sentiment is not None:
        trend = ""
        if ctx.sentiment_delta is not None:
            arrow = "▲" if ctx.sentiment_delta >= 0 else "▼"
            trend = f" ({arrow}{abs(ctx.sentiment_delta)} pts over window)"
        ev.append({"label": "Sentiment", "detail": f"{ctx.current_sentiment}/100{trend}"})
    ev.append(
        {
            "label": "Volume",
            "detail": f"{ctx.positive} positive / {ctx.neutral} neutral / {ctx.negative} negative",
        }
    )
    if ctx.spike_count:
        ev.append({"label": "Crisis", "detail": f"{ctx.spike_count} negative spike(s) in window"})
    if ctx.top_topics:
        ev.append(
            {"label": "Top issues", "detail": ", ".join(f"{t} ({c})" for t, c in ctx.top_topics)}
        )
    if ctx.top_emotions:
        ev.append(
            {"label": "Emotions", "detail": ", ".join(f"{e} ({c})" for e, c in ctx.top_emotions)}
        )
    if ctx.negative_cities:
        ev.append(
            {
                "label": "Negative hotspots",
                "detail": ", ".join(f"{c} ({n})" for c, n in ctx.negative_cities),
            }
        )
    if ctx.dm_count:
        ev.append({"label": "DMs", "detail": f"{ctx.dm_count} citizen DM(s)"})
    if ctx.misinfo_flagged:
        ev.append(
            {"label": "Misinformation", "detail": f"flagged ({ctx.misinfo_volume} claim mentions)"}
        )
    return ev


def _confidence_label(score: float) -> str:
    if score >= 0.66:
        return "high"
    if score >= 0.4:
        return "moderate"
    return "low"


def _heuristic_confidence(ctx: WarRoomContext) -> float:
    """More data → more confidence. Clamped to a sane band."""
    return round(min(0.9, 0.35 + min(ctx.data_points, 500) / 500 * 0.5), 2)


def _provider_name(llm: LlmClient) -> str:
    if isinstance(llm, AnthropicLlmClient):
        return "anthropic"
    if isinstance(llm, OpenRouterLlmClient):
        return "openrouter"
    return "fake"


def answer_question(
    db: Session, llm: LlmClient, politician_id: int, question: str, window_hours: int
) -> dict[str, Any]:
    """Produce a grounded strategic answer. Returns a dict matching WarRoomAnswer."""
    ctx = build_context(db, politician_id, window_hours)
    evidence = _evidence(ctx)

    briefing = {
        "window_hours": ctx.window_hours,
        "current_sentiment_0_100": ctx.current_sentiment,
        "sentiment_delta": ctx.sentiment_delta,
        "spike_count": ctx.spike_count,
        "counts": {"positive": ctx.positive, "neutral": ctx.neutral, "negative": ctx.negative},
        "top_topics": ctx.top_topics,
        "top_emotions": ctx.top_emotions,
        "negative_cities": ctx.negative_cities,
        "dm_count": ctx.dm_count,
        "misinfo_flagged": ctx.misinfo_flagged,
        "recent_negative_samples": ctx.negative_samples,
    }
    user_prompt = (
        f"QUESTION: {question}\n\nINTELLIGENCE BRIEFING (JSON):\n"
        f"{json.dumps(briefing, ensure_ascii=False)}"
    )

    raw = llm.complete(_SYSTEM_PROMPT, user_prompt, max_tokens=700)
    explanation, recommendations, confidence = _parse_llm(raw, ctx)

    label = _confidence_label(confidence)
    return {
        "politician_id": politician_id,
        "question": question,
        "explanation": explanation,
        "evidence": evidence,
        "recommendations": recommendations,
        "confidence": confidence,
        "confidence_label": label,
        "data_window_hours": window_hours,
        "data_points": ctx.data_points,
        "model_used": _provider_name(llm),
        "generated_at": now_ist().isoformat(),
    }


def _parse_llm(raw: str, ctx: WarRoomContext) -> tuple[str, list[str], float]:
    """Parse the LLM JSON; fall back to a deterministic answer on any failure."""
    fallback_reco = _fallback_recommendations(ctx)
    if raw:
        try:
            start, end = raw.find("{"), raw.rfind("}")
            if start != -1 and end != -1:
                data = json.loads(raw[start : end + 1])
                explanation = str(data.get("explanation", "")).strip()
                recos = [str(r).strip() for r in data.get("recommendations", []) if str(r).strip()]
                conf = data.get("confidence")
                confidence = (
                    float(conf)
                    if isinstance(conf, (int, float)) and 0 <= float(conf) <= 1
                    else _heuristic_confidence(ctx)
                )
                if explanation:
                    return explanation, (recos or fallback_reco), confidence
        except (ValueError, TypeError):
            log.warning("warroom_llm_parse_failed")
    return _fallback_explanation(ctx), fallback_reco, _heuristic_confidence(ctx)


def _fallback_explanation(ctx: WarRoomContext) -> str:
    if ctx.current_sentiment is None:
        return (
            "There isn't enough recent data in this window to read the public mood with "
            "confidence. Widen the window or check that ingestion is running."
        )
    mood = (
        "positive"
        if ctx.current_sentiment >= 60
        else "mixed" if ctx.current_sentiment >= 45 else "negative"
    )
    parts = [f"Public mood is {mood} at {ctx.current_sentiment}/100."]
    if ctx.spike_count:
        parts.append(f"There were {ctx.spike_count} negative spike(s) in this window.")
    if ctx.top_topics:
        parts.append("Top issues: " + ", ".join(t for t, _ in ctx.top_topics) + ".")
    if ctx.negative_cities:
        parts.append(
            "Negativity concentrates in " + ", ".join(c for c, _ in ctx.negative_cities) + "."
        )
    return " ".join(parts)


def _fallback_recommendations(ctx: WarRoomContext) -> list[str]:
    recos: list[str] = []
    if ctx.spike_count:
        recos.append("Address the recent negative spike with a clear, dated public response.")
    if ctx.negative_cities:
        recos.append(
            f"Prioritise a ground visit to {ctx.negative_cities[0][0]} (top negative area)."
        )
    if ctx.top_topics:
        recos.append(f"Lead messaging on '{ctx.top_topics[0][0]}', the most-discussed issue.")
    if ctx.misinfo_flagged:
        recos.append("Investigate and counter the flagged claim-style chatter before it spreads.")
    if not recos:
        recos.append("Maintain current engagement; no urgent issues detected in this window.")
    return recos
