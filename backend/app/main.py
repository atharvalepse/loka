"""FastAPI application entrypoint.

Run locally:  uvicorn app.main:app --reload --port 8000
The dashboard talks ONLY to this API; this API reads ONLY from Postgres/Redis.
"""

from __future__ import annotations

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app import __version__
from app.api.auth_users import enforce_politician_scope
from app.api.router import PUBLIC_ROUTERS, SCOPED_ROUTERS
from app.config import get_settings
from app.core.logging import configure_logging
from app.core.middleware import RateLimitMiddleware, SecurityHeadersMiddleware
from app.services.assets import upload_dir

settings = get_settings()
configure_logging(settings.log_level)

app = FastAPI(
    title=settings.app_name,
    version=__version__,
    summary="LOKA — AI Political Intelligence & Public Sentiment Operating System.",
)

# Allowed frontend origins: explicit production origins via CORS_ALLOW_ORIGINS
# (comma-separated, e.g. the deployed Vercel URL). In local/dev we additionally
# allow any localhost port via a regex so the Vite dev server "just works".
_allowed_origins = ["http://localhost:5173", "http://127.0.0.1:5173"] + [
    o.strip() for o in settings.cors_allow_origins.split(",") if o.strip()
]
_local_origin_regex = (
    r"https?://(localhost|127\.0\.0\.1)(:\d+)?" if settings.app_env != "production" else None
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_origin_regex=_local_origin_regex,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Order matters: rate limit runs first, then headers decorate every response.
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(RateLimitMiddleware)

# Uploaded assets/avatars, served read-only (no directory listing).
app.mount("/uploads", StaticFiles(directory=str(upload_dir())), name="uploads")

for router in PUBLIC_ROUTERS:
    app.include_router(router)
# Dashboard + content read paths are scoped to the caller's politician(s) when
# AUTH_ENABLED is true; the guard is a no-op otherwise (preserves the open demo).
for router in SCOPED_ROUTERS:
    app.include_router(router, dependencies=[Depends(enforce_politician_scope)])


@app.get("/", tags=["root"])
def root() -> dict[str, str]:
    """Tiny landing payload so the root path is not a 404."""
    return {"service": settings.app_name, "version": __version__, "docs": "/docs"}
