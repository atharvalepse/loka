"""Emotion intelligence (P1 / Pulse).

Classifies a mention into one of seven political emotions on top of the
positive/neutral/negative sentiment axis. Demo/offline mode uses a deterministic
multilingual lexicon (English + romanized & Devanagari Hindi/Marathi); the same
``detect_emotion`` contract can later be backed by an LLM without touching callers.

The detected emotion + a 0..1 confidence land on ``mentions.emotion`` /
``mentions.emotion_score`` and are rolled up on read by the Pulse API.
"""

from __future__ import annotations

# Canonical emotion set (order is the display order in the Pulse UI).
EMOTIONS = ("angry", "happy", "proud", "hopeful", "frustrated", "fearful", "disappointed")

# Keyword -> emotion. Lowercased substring match; first/strongest hit wins by the
# count of matches per emotion. Multilingual to match the topic dictionary style.
_EMOTION_LEXICON: dict[str, tuple[str, ...]] = {
    "angry": (
        "angry",
        "furious",
        "rage",
        "outrage",
        "disgust",
        "gussa",
        "गुस्सा",
        "संताप",
        "shameful",
        "shame",
        "sharam",
        "नीच",
        "worst",
        "pathetic",
    ),
    "happy": (
        "happy",
        "great",
        "good job",
        "wonderful",
        "love",
        "khush",
        "खुश",
        "आनंद",
        "thank you",
        "dhanyavad",
        "धन्यवाद",
        "excellent",
        "best",
    ),
    "proud": (
        "proud",
        "garv",
        "गर्व",
        "अभिमान",
        "honour",
        "honor",
        "salute",
        "history",
        "achievement",
        "गौरव",
    ),
    "hopeful": (
        "hope",
        "hopeful",
        "umeed",
        "उम्मीद",
        "आशा",
        "expect",
        "will improve",
        "better future",
        "vishwas",
        "विश्वास",
    ),
    "frustrated": (
        "frustrated",
        "fed up",
        "tired of",
        "again",
        "still no",
        "pareshan",
        "परेशान",
        "त्रस्त",
        "kab tak",
        "कब तक",
        "no action",
        "ignored",
    ),
    "fearful": (
        "fear",
        "afraid",
        "scared",
        "unsafe",
        "danger",
        "dar",
        "डर",
        "भय",
        "threat",
        "crime",
        "असुरक्षित",
    ),
    "disappointed": (
        "disappointed",
        "let down",
        "betrayed",
        "broken promise",
        "nirash",
        "निराश",
        "dhoka",
        "धोखा",
        "failed",
        "vishwasghat",
        "विश्वासघात",
    ),
}


def detect_emotion(text: str) -> tuple[str | None, float]:
    """Return ``(emotion, confidence)`` for a piece of text.

    ``confidence`` is a crude 0..1 signal based on how decisively one emotion
    dominates the keyword hits. Returns ``(None, 0.0)`` when nothing matches.
    """
    if not text:
        return None, 0.0
    low = text.lower()
    counts: dict[str, int] = {}
    for emotion, keywords in _EMOTION_LEXICON.items():
        hits = sum(1 for kw in keywords if kw in low)
        if hits:
            counts[emotion] = hits
    if not counts:
        return None, 0.0
    total = sum(counts.values())
    top_emotion = max(counts, key=lambda e: counts[e])
    confidence = round(counts[top_emotion] / total, 3)
    return top_emotion, confidence
