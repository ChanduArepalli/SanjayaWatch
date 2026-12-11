"""display settings

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-11 06:34:04.468851
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0003"
down_revision: str | Sequence[str] | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    for table in ("workspaces", "environments"):
        op.add_column(
            table,
            sa.Column(
                "display_settings",
                postgresql.JSONB(astext_type=sa.Text()),
                nullable=False,
                server_default=sa.text("'{}'::jsonb"),
            ),
        )
        op.alter_column(table, "display_settings", server_default=None)


def downgrade() -> None:
    op.drop_column("workspaces", "display_settings")
    op.drop_column("environments", "display_settings")
