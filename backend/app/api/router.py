"""Central router registry.

Keeps ``app.main`` free of per-module wiring: new API modules register here.
Routers in ``SCOPED_ROUTERS`` are mounted behind the per-politician scope
guard (a no-op while ``AUTH_ENABLED`` is false, preserving the open demo).
"""

from __future__ import annotations

from fastapi import APIRouter

from app.api.account import router as account_router
from app.api.analytics import router as analytics_router
from app.api.assets import router as assets_router
from app.api.auth_meta import router as auth_meta_router
from app.api.auth_users import router as auth_users_router
from app.api.automations import router as automations_router
from app.api.campaigns import router as campaigns_router
from app.api.connections import router as connections_router
from app.api.content import router as content_router
from app.api.crisis import router as crisis_router
from app.api.dashboard import router as dashboard_router
from app.api.engagement import router as engagement_router
from app.api.health import router as health_router
from app.api.intelligence import router as intelligence_router
from app.api.internal import router as internal_router
from app.api.notifications import router as notifications_router
from app.api.onboarding import router as onboarding_router
from app.api.pulse import router as pulse_router
from app.api.studio import router as studio_router
from app.api.warroom import router as warroom_router
from app.api.webhooks_manychat import router as manychat_router

# Open endpoints: health, end-user auth, Meta OAuth, webhooks, worker-internal.
# The account router resolves its own user (demo owner when auth is off).
PUBLIC_ROUTERS: list[APIRouter] = [
    health_router,
    auth_users_router,
    auth_meta_router,
    manychat_router,
    internal_router,
    account_router,
    onboarding_router,
]

# Read/act endpoints scoped to the caller's politician(s) when auth is on.
SCOPED_ROUTERS: list[APIRouter] = [
    dashboard_router,
    content_router,
    pulse_router,
    warroom_router,
    engagement_router,
    intelligence_router,
    crisis_router,
    studio_router,
    connections_router,
    campaigns_router,
    assets_router,
    automations_router,
    notifications_router,
    analytics_router,
]
