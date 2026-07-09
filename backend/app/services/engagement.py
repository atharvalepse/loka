"""Engagement (P3): Citizen Inbox classification + AI reply generation.

Classifies incoming public messages (comments / mentions / DMs) into actionable
categories, and drafts a personalised, tone-aware reply via the configured LLM.
Classification is a deterministic multilingual lexicon (works offline); reply
generation uses ``get_llm_client`` (Claude/OpenRouter, Fake in demo).
"""

from __future__ import annotations

from app.clients.llm import LlmClient

# Inbox categories.
CATEGORIES = ("complaint", "praise", "suggestion", "request", "media_inquiry")

# Reply tones the strategist can pick.
TONES = ("formal", "friendly", "empathetic", "youth", "local_language")

_CATEGORY_LEXICON: dict[str, tuple[str, ...]] = {
    "media_inquiry": (
        "journalist",
        "reporter",
        "press",
        "interview",
        "your comment",
        "statement for",
        "for our channel",
        "media",
        "byte",
        "quote for",
    ),
    "praise": (
        "thank",
        "great work",
        "well done",
        "good job",
        "proud",
        "love your",
        "best",
        "congratulations",
        "dhanyavad",
        "धन्यवाद",
        "shabash",
        "excellent",
    ),
    "complaint": (
        "worst",
        "problem",
        "not working",
        "fail",
        "corruption",
        "no water",
        "no road",
        "fed up",
        "pathetic",
        "broken",
        "shame",
        "pareshan",
        "परेशान",
        "kharab",
        "खराब",
    ),
    "suggestion": (
        "should",
        "suggest",
        "idea",
        "recommend",
        "why not",
        "please consider",
        "better if",
        "sujhav",
        "सुझाव",
    ),
    "request": (
        "please",
        "kindly",
        "request",
        "need",
        "can you",
        "when will",
        "demand",
        "vinanti",
        "विनंती",
        "madad",
        "मदद",
    ),
}

# Tone -> extra system guidance for the reply.
_TONE_GUIDANCE: dict[str, str] = {
    "formal": "Use a respectful, official tone suitable for a public office.",
    "friendly": "Use a warm, approachable, conversational tone.",
    "empathetic": "Lead with empathy; acknowledge the person's feelings before the substance.",
    "youth": "Use an energetic, modern tone that resonates with young voters (no slang overload).",
    "local_language": (
        "Reply in the citizen's likely local language (Hindi or Marathi). Keep it natural."
    ),
}


def classify_message(text: str) -> tuple[str, float]:
    """Classify a citizen message into a category + a crude 0..1 confidence."""
    if not text:
        return "request", 0.0
    low = text.lower()
    counts: dict[str, int] = {}
    for category, keywords in _CATEGORY_LEXICON.items():
        hits = sum(1 for kw in keywords if kw in low)
        if hits:
            counts[category] = hits
    if not counts:
        return "request", 0.0
    total = sum(counts.values())
    top = max(counts, key=lambda c: counts[c])
    return top, round(counts[top] / total, 3)


def generate_reply(
    llm: LlmClient,
    text: str,
    *,
    category: str,
    tone: str,
    politician_name: str,
    constituency: str | None = None,
    max_tokens: int = 350,
) -> str:
    """Draft a personalised reply to a citizen message in the requested tone."""
    tone = tone if tone in TONES else "friendly"
    guidance = _TONE_GUIDANCE[tone]
    where = f" representing {constituency}" if constituency else ""
    system = (
        f"You are drafting a public reply on behalf of {politician_name}, an Indian "
        f"politician{where}. You are replying to a citizen {category}. "
        f"{guidance} Be concise (2-4 sentences), specific, sincere, and action-oriented. "
        "Do not over-promise. Sign off warmly. Output ONLY the reply text."
    )
    reply = llm.complete(system, text, max_tokens=max_tokens)
    if reply.strip():
        return reply.strip()
    return _fallback_reply(category, tone, politician_name)


def _fallback_reply(category: str, tone: str, politician_name: str) -> str:
    """Deterministic reply when the LLM is unavailable (keeps the inbox usable)."""
    base = {
        "complaint": "Thank you for raising this. I take this concern seriously and my team "
        "is looking into it. We will share an update on the action taken soon.",
        "praise": "Thank you so much for your kind words — they mean a lot and keep our team "
        "motivated to do more for you.",
        "suggestion": "Thank you for this thoughtful suggestion. I have noted it and will "
        "explore how we can take it forward.",
        "request": "Thank you for reaching out. I have noted your request and my office will "
        "follow up on the next steps.",
        "media_inquiry": "Thank you for reaching out. Please contact my media office and we "
        "will arrange a response at the earliest.",
    }.get(category, "Thank you for reaching out. My office will follow up shortly.")
    return f"{base}\n\n— {politician_name}"
