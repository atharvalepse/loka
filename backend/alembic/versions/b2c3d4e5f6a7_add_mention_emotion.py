"""add emotion columns to mentions (P1 Pulse)

Revision ID: b2c3d4e5f6a7
Revises: a1b2c3d4e5f6
Create Date: 2026-06-25 00:30:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa

revision: str = "b2c3d4e5f6a7"
down_revision: str | None = "a1b2c3d4e5f6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("mentions", sa.Column("emotion", sa.String(length=16), nullable=True))
    op.add_column("mentions", sa.Column("emotion_score", sa.Float(), nullable=True))


def downgrade() -> None:
    op.drop_column("mentions", "emotion_score")
    op.drop_column("mentions", "emotion")
