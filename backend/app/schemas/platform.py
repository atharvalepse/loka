"""P7 platform shapes: connections, campaigns, assets, automations,
notifications, analytics."""

from __future__ import annotations

from datetime import date, datetime

from pydantic import BaseModel, Field


# ── Connections ──────────────────────────────────────────────────────────────
class ProviderOut(BaseModel):
    platform: str
    label: str
    kind: str
    oauth: str


class SocialAccountOut(BaseModel):
    id: int
    platform: str
    handle: str
    display_name: str | None
    status: str
    health: int
    followers: int
    connected_at: datetime
    last_synced_at: datetime | None


class ConnectIn(BaseModel):
    platform: str
    handle: str = Field(min_length=1, max_length=120)


# ── Campaigns ────────────────────────────────────────────────────────────────
class CampaignTaskOut(BaseModel):
    id: int
    title: str
    assignee: str | None
    status: str
    is_milestone: bool
    due_date: date | None


class CampaignAnalyticsOut(BaseModel):
    mentions: int
    topic_mentions: int
    avg_sentiment: float
    tasks_total: int
    tasks_done: int
    content_items: int
    roi_mentions_per_1k: float | None
    progress_pct: int
    budget_used_pct: int


class CampaignOut(BaseModel):
    id: int
    name: str
    goal: str | None
    description: str | None
    status: str
    budget_total: float
    budget_spent: float
    audience: dict
    platforms: list[str]
    topics: list[str]
    color: str | None
    start_date: date
    end_date: date
    created_at: datetime


class CampaignDetailOut(CampaignOut):
    tasks: list[CampaignTaskOut]
    analytics: CampaignAnalyticsOut


class CampaignIn(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    goal: str | None = Field(default=None, max_length=200)
    description: str | None = None
    status: str = "draft"
    budget_total: float = Field(default=0, ge=0)
    budget_spent: float = Field(default=0, ge=0)
    audience: dict = Field(default_factory=dict)
    platforms: list[str] = Field(default_factory=list)
    topics: list[str] = Field(default_factory=list)
    color: str | None = None
    start_date: date
    end_date: date


class CampaignTaskIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    assignee: str | None = None
    is_milestone: bool = False
    due_date: date | None = None


class CampaignTaskUpdateIn(BaseModel):
    title: str | None = None
    assignee: str | None = None
    status: str | None = None
    is_milestone: bool | None = None
    due_date: date | None = None


# ── Assets ───────────────────────────────────────────────────────────────────
class AssetOut(BaseModel):
    id: int
    kind: str
    title: str
    url: str
    mime: str | None
    size_bytes: int
    tags: list[str]
    collection: str | None
    favorite: bool
    archived: bool
    created_at: datetime


class AssetUploadIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    data_b64: str = Field(min_length=8)
    kind: str = "image"
    tags: list[str] = Field(default_factory=list)
    collection: str | None = None


class AssetGenerateIn(BaseModel):
    prompt: str = Field(min_length=2, max_length=500)
    collection: str | None = None


class AssetUpdateIn(BaseModel):
    title: str | None = None
    tags: list[str] | None = None
    collection: str | None = None
    favorite: bool | None = None
    archived: bool | None = None


# ── Automations ──────────────────────────────────────────────────────────────
class RecipeOut(BaseModel):
    kind: str
    label: str


class AutomationRunOut(BaseModel):
    id: int
    status: str
    detail: str | None
    created_at: datetime


class AutomationOut(BaseModel):
    id: int
    kind: str
    name: str
    schedule: str
    enabled: bool
    config: dict
    last_run_at: datetime | None
    last_runs: list[AutomationRunOut] = Field(default_factory=list)


class AutomationIn(BaseModel):
    kind: str
    name: str | None = None
    schedule: str = "weekly"
    config: dict = Field(default_factory=dict)


class AutomationUpdateIn(BaseModel):
    name: str | None = None
    schedule: str | None = None
    enabled: bool | None = None
    config: dict | None = None


# ── Notifications ────────────────────────────────────────────────────────────
class NotificationOut(BaseModel):
    id: int
    kind: str
    title: str
    body: str | None
    link: str | None
    read: bool
    created_at: datetime


class NotificationsPage(BaseModel):
    politician_id: int
    unread: int
    items: list[NotificationOut]


class MarkReadIn(BaseModel):
    ids: list[int] = Field(default_factory=list)  # empty ⇒ mark all


# ── Analytics ────────────────────────────────────────────────────────────────
class BestSlot(BaseModel):
    day: str
    hour: int
    score: int


class BestTimesOut(BaseModel):
    grid: list[list[int]]  # 7 × 24 average engagement
    weekdays: list[str]
    peak: int
    top_slots: list[BestSlot]


class ExecutiveSummaryOut(BaseModel):
    reach: int
    impressions: int
    engagement: int
    engagement_rate_pct: float
    avg_sentiment: float
    mentions: int
    engagement_by_platform: dict[str, int]


class ExecutiveOut(BaseModel):
    politician_id: int
    window_hours: int
    summary: ExecutiveSummaryOut
    best_times: BestTimesOut
    recommendations: list[str]
    generated_at: datetime
