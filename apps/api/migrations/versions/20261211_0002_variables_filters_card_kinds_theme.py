"""variables filters card kinds theme

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-11 05:18:49.603278
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0002"
down_revision: str | Sequence[str] | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # New NOT NULL columns get a temporary server default so existing rows are filled, then the
    # default is dropped (the application always sets these columns).
    filled = [
        (
            "cards",
            sa.Column("kind", sa.String(length=20), nullable=False, server_default="question"),
        ),
        (
            "cards",
            sa.Column(
                "parameter_mappings",
                postgresql.JSONB(astext_type=sa.Text()),
                nullable=False,
                server_default=sa.text("'{}'::jsonb"),
            ),
        ),
        (
            "dashboards",
            sa.Column(
                "filters",
                postgresql.JSONB(astext_type=sa.Text()),
                nullable=False,
                server_default=sa.text("'[]'::jsonb"),
            ),
        ),
        (
            "questions",
            sa.Column(
                "parameters",
                postgresql.JSONB(astext_type=sa.Text()),
                nullable=False,
                server_default=sa.text("'[]'::jsonb"),
            ),
        ),
    ]
    for table, column in filled:
        op.add_column(table, column)
    op.add_column("cards", sa.Column("url", sa.String(length=2000), nullable=True))
    op.add_column("dashboards", sa.Column("refresh_seconds", sa.Integer(), nullable=True))
    op.add_column("workspaces", sa.Column("theme_color", sa.String(length=60), nullable=True))
    # Cards without a question were text notes before card kinds existed.
    op.execute("UPDATE cards SET kind = 'text' WHERE question_id IS NULL")
    for table, column in filled:
        op.alter_column(table, column.name, server_default=None)


def downgrade() -> None:
    op.drop_column("workspaces", "theme_color")
    op.drop_column("questions", "parameters")
    op.drop_column("dashboards", "refresh_seconds")
    op.drop_column("dashboards", "filters")
    op.drop_column("cards", "parameter_mappings")
    op.drop_column("cards", "url")
    op.drop_column("cards", "kind")
