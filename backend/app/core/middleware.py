"""HTTP middleware: security headers + per-IP rate limiting.

The limiter is an in-process sliding window (deque of timestamps per client).
That is deliberately dependency-free and adequate for a single API process; a
multi-replica deployment should swap the store for Redis (same interface).
"""

from __future__ import annotations

import time
from collections import deque
from collections.abc import Awaitable, Callable

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware

from app.config import get_settings

_WRITE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
# Paths exempt from limiting (health probes, internal cron).
_EXEMPT_PREFIXES = ("/health", "/api/internal")


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Baseline security headers on every response."""

    async def dispatch(
        self, request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault(
            "Permissions-Policy", "camera=(), microphone=(), geolocation=()"
        )
        return response


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Sliding-window limiter: N requests / window per client IP, writes stricter."""

    def __init__(self, app) -> None:  # type: ignore[no-untyped-def]
        super().__init__(app)
        self._hits: dict[str, deque[float]] = {}
        self._write_hits: dict[str, deque[float]] = {}

    def _allow(self, store: dict[str, deque[float]], key: str, limit: int, window: float) -> bool:
        now = time.monotonic()
        q = store.setdefault(key, deque())
        while q and now - q[0] > window:
            q.popleft()
        if len(q) >= limit:
            return False
        q.append(now)
        return True

    async def dispatch(
        self, request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        settings = get_settings()
        if not settings.rate_limit_enabled or request.url.path.startswith(_EXEMPT_PREFIXES):
            return await call_next(request)
        client = request.client.host if request.client else "unknown"
        window = float(settings.rate_limit_window_seconds)
        if not self._allow(self._hits, client, settings.rate_limit_requests, window):
            return Response(
                content='{"detail":"Rate limit exceeded. Slow down."}',
                status_code=429,
                media_type="application/json",
                headers={"Retry-After": str(settings.rate_limit_window_seconds)},
            )
        if request.method in _WRITE_METHODS and not self._allow(
            self._write_hits, client, settings.rate_limit_write_requests, window
        ):
            return Response(
                content='{"detail":"Write rate limit exceeded. Slow down."}',
                status_code=429,
                media_type="application/json",
                headers={"Retry-After": str(settings.rate_limit_window_seconds)},
            )
        return await call_next(request)
