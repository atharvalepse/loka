"""LLM client for topic extraction, the AI Brief, and the War Room.

LOKA is provider-agnostic. Three implementations share one ``LlmClient`` protocol:

* ``FakeLlmClient``       — deterministic canned completions (offline/tests).
* ``AnthropicLlmClient``  — Claude via the Messages API (recommended brain).
* ``OpenRouterLlmClient`` — OpenAI-compatible chat completions (free/paid models).

The provider is chosen by ``settings.llm_provider`` ("auto" | "anthropic" |
"openrouter"). Every live HTTP call is wrapped in ``resilient_call`` and returns
"" on failure so callers degrade gracefully (architecture rule 3).
"""

from __future__ import annotations

from typing import Any, Protocol

import httpx

from app.clients.resilient import ExternalServiceError, resilient_call
from app.config import Settings, get_settings


class LlmClient(Protocol):
    def complete(self, system: str, user: str, *, max_tokens: int = 600) -> str: ...


class FakeLlmClient:
    """Deterministic offline LLM. Echoes a compact, useful canned response so the
    topic + brief pipelines run without network."""

    def complete(self, system: str, user: str, *, max_tokens: int = 600) -> str:
        low = user.lower()
        sys_low = system.lower()
        if "speechwriter" in sys_low:
            return (
                "Respected sisters and brothers, thank you for being here today. We have heard "
                "your voices on roads, water, and jobs — and we are acting, not just promising. "
                "In the coming months we will publish a dated plan for every ward, hold monthly "
                "open hours, and measure ourselves by what changes on the ground. Your trust is "
                "my responsibility. Together, we will build the future we deserve. Jai Hind."
            )
        if "campaign manifesto" in sys_low:
            return (
                "# Our Promise to You\n\n"
                "**Civic services:** Fix water and roads ward-by-ward with a public tracker.\n"
                "**Jobs & youth:** A local skilling centre and a small-business fast-track desk.\n"
                "**Health & care:** Extend primary health hours and a women's helpline.\n"
                "**Accountability:** Monthly open hours and a published progress scorecard."
            )
        if "town-hall audience" in sys_low:
            return (
                "Likely reactions: students and youth are hopeful but want timelines; farmers and "
                "women are skeptical after past delays; business owners will press on costs. "
                "Toughest questions: (1) What changes in 90 days? (2) How is this funded? "
                "(3) Why did the last promise stall? Prepare specifics before going public."
            )
        if "drafting a public reply" in sys_low:
            # Engagement reply prompt -> a warm, generic citizen reply.
            return (
                "Thank you for taking the time to write to me. I hear your concern and my "
                "team is already looking into it — we'll share a concrete update soon. Your "
                "voice is exactly what keeps our work honest and on track."
            )
        if "chief political strategist" in sys_low or "war room" in sys_low:
            # War Room prompt -> deterministic strategist JSON grounded in the brief.
            return (
                '{"explanation": "Public mood is mixed and recently slipped on a '
                "negative spike concentrated around civic issues like roads and water. "
                'The opposition has not yet amplified it, so there is a short window to act.", '
                '"recommendations": ["Issue a clear statement with a dated repair timeline '
                'for the worst-hit ward", "Do a visible ground visit in the most negative city '
                'within 48 hours", "Hold the line on messaging \\u2014 do not over-react to the '
                'spike publicly until it is verified"], "confidence": 0.62}'
            )
        if "extract topics" in system.lower() or "topics" in system.lower():
            # Topic-extraction prompt -> return a JSON array of topics from keywords seen.
            topics = []
            for kw, topic in (
                ("road", "roads"),
                ("water", "water"),
                ("corrupt", "corruption"),
                ("job", "employment"),
                ("rally", "events"),
                ("health", "healthcare"),
            ):
                if kw in low:
                    topics.append(topic)
            return '{"topics": ' + str(topics).replace("'", '"') + "}"
        # AI Brief prompt -> a short canned brief.
        return (
            "Sentiment is mixed with a recent negative spike. Top concerns: roads and water. "
            "Recommended actions: (1) issue a statement on the road repair timeline, "
            "(2) schedule a ward visit in the most negative city, (3) monitor the spike for 24h."
        )


class AnthropicLlmClient:
    """Live Claude client via the Anthropic Messages API."""

    def __init__(self, settings: Settings, *, model: str | None = None) -> None:
        self._key = settings.anthropic_api_key.get_secret_value()
        self._base = settings.anthropic_base_url.rstrip("/")
        self._model = model or settings.anthropic_model

    def complete(self, system: str, user: str, *, max_tokens: int = 600) -> str:
        if not self._key:
            return ""

        def _call() -> str:
            headers = {
                "x-api-key": self._key,
                "anthropic-version": "2023-06-01",
                "content-type": "application/json",
            }
            body: dict[str, Any] = {
                "model": self._model,
                "max_tokens": max_tokens,
                "temperature": 0.3,
                "system": system,
                "messages": [{"role": "user", "content": user}],
            }
            try:
                resp = httpx.post(
                    f"{self._base}/v1/messages", headers=headers, json=body, timeout=60
                )
            except httpx.HTTPError as exc:
                raise ExternalServiceError(f"transport: {exc}") from exc
            if resp.status_code >= 400:
                raise ExternalServiceError(f"http {resp.status_code}: {resp.text[:200]}")
            data = resp.json()
            # Messages API returns a list of content blocks; concatenate the text ones.
            parts = [
                str(block.get("text", ""))
                for block in data.get("content", [])
                if block.get("type") == "text"
            ]
            return "".join(parts)

        return resilient_call(_call, default="", op="anthropic.complete")


class OpenRouterLlmClient:
    """Live OpenRouter client (OpenAI-compatible chat completions)."""

    def __init__(self, settings: Settings, *, model: str | None = None) -> None:
        self._key = settings.openrouter_api_key.get_secret_value()
        self._base = settings.openrouter_base_url.rstrip("/")
        self._model = model or settings.openrouter_model

    def complete(self, system: str, user: str, *, max_tokens: int = 600) -> str:
        if not self._key:
            return ""

        def _call() -> str:
            headers = {
                "Authorization": f"Bearer {self._key}",
                "HTTP-Referer": "https://loka.local",  # OpenRouter attribution (optional)
                "X-Title": "LOKA",
            }
            body: dict[str, Any] = {
                "model": self._model,
                "messages": [
                    {"role": "system", "content": system},
                    {"role": "user", "content": user},
                ],
                "max_tokens": max_tokens,
                "temperature": 0.3,
            }
            try:
                resp = httpx.post(
                    f"{self._base}/chat/completions", headers=headers, json=body, timeout=60
                )
            except httpx.HTTPError as exc:
                raise ExternalServiceError(f"transport: {exc}") from exc
            if resp.status_code >= 400:
                raise ExternalServiceError(f"http {resp.status_code}: {resp.text[:200]}")
            data = resp.json()
            return str(data["choices"][0]["message"]["content"])

        return resilient_call(_call, default="", op="openrouter.complete")


def _has_anthropic(settings: Settings) -> bool:
    return bool(settings.anthropic_api_key.get_secret_value())


def _has_openrouter(settings: Settings) -> bool:
    return bool(settings.openrouter_api_key.get_secret_value())


def get_llm_client(settings: Settings | None = None, *, model: str | None = None) -> LlmClient:
    """Factory: pick the LLM backend per ``settings.llm_provider``.

    Returns the Fake client in demo/test mode or when no provider key is configured,
    so the pipelines always run. ``model`` overrides the default model for the chosen
    provider (used by the War Room to opt into a heavier Claude model).
    """
    settings = settings or get_settings()
    if settings.use_fake_clients:
        return FakeLlmClient()

    provider = settings.llm_provider.lower()
    if provider == "anthropic" and _has_anthropic(settings):
        return AnthropicLlmClient(settings, model=model)
    if provider == "openrouter" and _has_openrouter(settings):
        return OpenRouterLlmClient(settings, model=model)
    if provider == "auto":
        if _has_anthropic(settings):
            return AnthropicLlmClient(settings, model=model)
        if _has_openrouter(settings):
            return OpenRouterLlmClient(settings, model=model)
    return FakeLlmClient()


def get_warroom_llm_client(settings: Settings | None = None) -> LlmClient:
    """War Room brain — uses ``warroom_model`` (heavier Claude model) when set."""
    settings = settings or get_settings()
    model = settings.warroom_model or None
    return get_llm_client(settings, model=model)
