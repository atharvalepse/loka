"""ORM models. Importing this package registers all tables on ``Base.metadata``
(needed by Alembic autogenerate and tests)."""

from app.models.aggregate import Aggregate
from app.models.alert import Alert
from app.models.api_key import ApiKey
from app.models.app_user import AppUser
from app.models.asset import Asset
from app.models.audience_geo import AudienceGeo
from app.models.audit_log import AuditLog
from app.models.automation import Automation, AutomationRun
from app.models.campaign import Campaign, CampaignTask
from app.models.competitor import Competitor
from app.models.content_item import ContentItem
from app.models.mention import Mention
from app.models.notification import Notification
from app.models.politician import Politician
from app.models.post_metric import PostMetric
from app.models.social_account import SocialAccount
from app.models.user_session import UserSession

__all__ = [
    "Aggregate",
    "Alert",
    "ApiKey",
    "AppUser",
    "Asset",
    "AudienceGeo",
    "AuditLog",
    "Automation",
    "AutomationRun",
    "Campaign",
    "CampaignTask",
    "Competitor",
    "ContentItem",
    "Mention",
    "Notification",
    "Politician",
    "PostMetric",
    "SocialAccount",
    "UserSession",
]
