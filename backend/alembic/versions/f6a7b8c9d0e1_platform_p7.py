"""P7 platform: profiles, sessions, api keys, social accounts, campaigns,
assets, automations, notifications, audit logs + content workflow columns.

Revision ID: f6a7b8c9d0e1
Revises: e5f6a7b8c9d0
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision: str = "f6a7b8c9d0e1"
down_revision: str | None = "e5f6a7b8c9d0"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ── app_users: profile / security / billing columns ──────────────────
    op.add_column("app_users", sa.Column("full_name", sa.String(120)))
    op.add_column("app_users", sa.Column("username", sa.String(60)))
    op.add_column("app_users", sa.Column("bio", sa.Text()))
    op.add_column("app_users", sa.Column("company", sa.String(120)))
    op.add_column("app_users", sa.Column("website", sa.String(200)))
    op.add_column("app_users", sa.Column("phone", sa.String(30)))
    op.add_column("app_users", sa.Column("avatar_url", sa.String(500)))
    op.add_column(
        "app_users", sa.Column("socials", JSONB, server_default=sa.text("'{}'"), nullable=False)
    )
    op.add_column(
        "app_users", sa.Column("prefs", JSONB, server_default=sa.text("'{}'"), nullable=False)
    )
    op.add_column("app_users", sa.Column("totp_secret", sa.String(64)))
    op.add_column(
        "app_users",
        sa.Column("plan", sa.String(20), server_default="free", nullable=False),
    )
    op.create_index("ix_app_users_username", "app_users", ["username"], unique=True)

    # ── content_items: publishing workflow ───────────────────────────────
    op.alter_column("content_items", "status", type_=sa.String(20))
    op.add_column("content_items", sa.Column("approved_by", sa.String(120)))
    op.add_column("content_items", sa.Column("published_at", sa.DateTime(timezone=True)))

    # ── user_sessions ─────────────────────────────────────────────────────
    op.create_table(
        "user_sessions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("app_users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("token_hash", sa.String(64), nullable=False),
        sa.Column("user_agent", sa.String(300)),
        sa.Column("ip", sa.String(64)),
        sa.Column("revoked", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "last_seen_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index("ix_user_sessions_user_id", "user_sessions", ["user_id"])
    op.create_index("ix_user_sessions_token_hash", "user_sessions", ["token_hash"])

    # ── api_keys ──────────────────────────────────────────────────────────
    op.create_table(
        "api_keys",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("app_users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("prefix", sa.String(16), nullable=False),
        sa.Column("key_hash", sa.String(64), nullable=False),
        sa.Column("revoked", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("last_used_at", sa.DateTime(timezone=True)),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.create_index("ix_api_keys_user_id", "api_keys", ["user_id"])
    op.create_index("ix_api_keys_key_hash", "api_keys", ["key_hash"], unique=True)

    # ── social_accounts ───────────────────────────────────────────────────
    op.create_table(
        "social_accounts",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "politician_id",
            sa.Integer(),
            sa.ForeignKey("politicians.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("platform", sa.String(20), nullable=False),
        sa.Column("handle", sa.String(120), nullable=False),
        sa.Column("display_name", sa.String(160)),
        sa.Column("status", sa.String(16), server_default="connected", nullable=False),
        sa.Column("health", sa.Integer(), server_default="100", nullable=False),
        sa.Column("followers", sa.Integer(), server_default="0", nullable=False),
        sa.Column("meta", JSONB, server_default=sa.text("'{}'"), nullable=False),
        sa.Column(
            "connected_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column("last_synced_at", sa.DateTime(timezone=True)),
        sa.UniqueConstraint("politician_id", "platform", "handle", name="uq_social_account"),
    )
    op.create_index("ix_social_accounts_politician_id", "social_accounts", ["politician_id"])

    # ── campaigns + campaign_tasks ───────────────────────────────────────
    op.create_table(
        "campaigns",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "politician_id",
            sa.Integer(),
            sa.ForeignKey("politicians.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("name", sa.String(160), nullable=False),
        sa.Column("goal", sa.String(200)),
        sa.Column("description", sa.Text()),
        sa.Column("status", sa.String(12), server_default="draft", nullable=False),
        sa.Column("budget_total", sa.Float(), server_default="0", nullable=False),
        sa.Column("budget_spent", sa.Float(), server_default="0", nullable=False),
        sa.Column("audience", JSONB, server_default=sa.text("'{}'"), nullable=False),
        sa.Column("platforms", JSONB, server_default=sa.text("'[]'"), nullable=False),
        sa.Column("topics", JSONB, server_default=sa.text("'[]'"), nullable=False),
        sa.Column("color", sa.String(16)),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("end_date", sa.Date(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.create_index("ix_campaigns_politician_id", "campaigns", ["politician_id"])
    op.create_table(
        "campaign_tasks",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "campaign_id",
            sa.Integer(),
            sa.ForeignKey("campaigns.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("assignee", sa.String(120)),
        sa.Column("status", sa.String(8), server_default="todo", nullable=False),
        sa.Column("is_milestone", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("due_date", sa.Date()),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.create_index("ix_campaign_tasks_campaign_id", "campaign_tasks", ["campaign_id"])

    # content_items.campaign_id (after campaigns exists)
    op.add_column(
        "content_items",
        sa.Column(
            "campaign_id",
            sa.Integer(),
            sa.ForeignKey("campaigns.id", ondelete="SET NULL"),
        ),
    )
    op.create_index("ix_content_items_campaign_id", "content_items", ["campaign_id"])

    # ── assets ────────────────────────────────────────────────────────────
    op.create_table(
        "assets",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "politician_id",
            sa.Integer(),
            sa.ForeignKey("politicians.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("kind", sa.String(12), server_default="image", nullable=False),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("url", sa.String(500), nullable=False),
        sa.Column("mime", sa.String(80)),
        sa.Column("size_bytes", sa.Integer(), server_default="0", nullable=False),
        sa.Column("tags", JSONB, server_default=sa.text("'[]'"), nullable=False),
        sa.Column("collection", sa.String(80)),
        sa.Column("favorite", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("archived", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("meta", JSONB, server_default=sa.text("'{}'"), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.create_index("ix_assets_politician_id", "assets", ["politician_id"])
    op.create_index("ix_assets_collection", "assets", ["collection"])

    # ── automations + runs ────────────────────────────────────────────────
    op.create_table(
        "automations",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "politician_id",
            sa.Integer(),
            sa.ForeignKey("politicians.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("kind", sa.String(40), nullable=False),
        sa.Column("name", sa.String(160), nullable=False),
        sa.Column("schedule", sa.String(10), server_default="weekly", nullable=False),
        sa.Column("enabled", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("config", JSONB, server_default=sa.text("'{}'"), nullable=False),
        sa.Column("last_run_at", sa.DateTime(timezone=True)),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.create_index("ix_automations_politician_id", "automations", ["politician_id"])
    op.create_table(
        "automation_runs",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "automation_id",
            sa.Integer(),
            sa.ForeignKey("automations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("status", sa.String(8), server_default="success", nullable=False),
        sa.Column("detail", sa.Text()),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.create_index("ix_automation_runs_automation_id", "automation_runs", ["automation_id"])

    # ── notifications ─────────────────────────────────────────────────────
    op.create_table(
        "notifications",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "politician_id",
            sa.Integer(),
            sa.ForeignKey("politicians.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "user_id", sa.Integer(), sa.ForeignKey("app_users.id", ondelete="CASCADE")
        ),
        sa.Column("kind", sa.String(16), server_default="system", nullable=False),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("body", sa.Text()),
        sa.Column("link", sa.String(200)),
        sa.Column("read", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.create_index("ix_notifications_politician_id", "notifications", ["politician_id"])
    op.create_index("ix_notifications_user_id", "notifications", ["user_id"])

    # ── audit_logs ────────────────────────────────────────────────────────
    op.create_table(
        "audit_logs",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "user_id", sa.Integer(), sa.ForeignKey("app_users.id", ondelete="SET NULL")
        ),
        sa.Column("actor", sa.String(160), server_default="anonymous", nullable=False),
        sa.Column("action", sa.String(60), nullable=False),
        sa.Column("entity", sa.String(60)),
        sa.Column("entity_id", sa.String(60)),
        sa.Column("detail", sa.Text()),
        sa.Column("ip", sa.String(64)),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.create_index("ix_audit_logs_user_id", "audit_logs", ["user_id"])


def downgrade() -> None:
    op.drop_table("audit_logs")
    op.drop_table("notifications")
    op.drop_table("automation_runs")
    op.drop_table("automations")
    op.drop_table("assets")
    op.drop_index("ix_content_items_campaign_id", table_name="content_items")
    op.drop_column("content_items", "campaign_id")
    op.drop_table("campaign_tasks")
    op.drop_table("campaigns")
    op.drop_table("social_accounts")
    op.drop_table("api_keys")
    op.drop_table("user_sessions")
    op.drop_column("content_items", "published_at")
    op.drop_column("content_items", "approved_by")
    op.alter_column("content_items", "status", type_=sa.String(12))
    op.drop_index("ix_app_users_username", table_name="app_users")
    for col in (
        "plan",
        "totp_secret",
        "prefs",
        "socials",
        "avatar_url",
        "phone",
        "website",
        "company",
        "bio",
        "username",
        "full_name",
    ):
        op.drop_column("app_users", col)
