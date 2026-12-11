"""snippets

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-11 07:15:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0004"
down_revision: str | Sequence[str] | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "snippets",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column("public_id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("workspace_id", sa.BigInteger(), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("description", sa.String(length=500), nullable=True),
        sa.Column("content", sa.Text(), nullable=False),
        sa.ForeignKeyConstraint(["workspace_id"], ["workspaces.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("workspace_id", "name", name="uq_snippets_name"),
    )
    op.create_index("ix_snippets_public_id", "snippets", ["public_id"], unique=True)
    op.create_index("ix_snippets_workspace_id", "snippets", ["workspace_id"])
    op.create_index("ix_snippets_name", "snippets", ["name"])


def downgrade() -> None:
    op.drop_index("ix_snippets_name", table_name="snippets")
    op.drop_index("ix_snippets_workspace_id", table_name="snippets")
    op.drop_index("ix_snippets_public_id", table_name="snippets")
    op.drop_table("snippets")
