"""Workspaces and their environments."""

from sqlalchemy import BigInteger, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field

from sanjayawatch.models.base import BaseTable


class Workspace(BaseTable, table=True):
    __tablename__ = "workspaces"

    name: str = Field(max_length=120)
    slug: str = Field(max_length=120, unique=True, index=True)
    # Accent colour for this workspace's UI, oklch(); NULL uses the default theme.
    theme_color: str | None = Field(default=None, max_length=60)
    # Date / time / number display defaults for the workspace (see schemas/display.py).
    display_settings: dict[str, str | int] = Field(default_factory=dict, sa_type=JSONB)


class Environment(BaseTable, table=True):
    __tablename__ = "environments"
    __table_args__ = (UniqueConstraint("workspace_id", "slug", name="uq_environments_slug"),)

    workspace_id: int = Field(
        foreign_key="workspaces.id", index=True, ondelete="CASCADE", sa_type=BigInteger
    )
    name: str = Field(max_length=80)
    slug: str = Field(max_length=80)
    color: str = Field(default="oklch(0.62 0.15 150)", max_length=40)
    position: int = Field(default=0)
    is_protected: bool = Field(default=False)
    is_default: bool = Field(default=False)
    # Overrides of the workspace display settings for this environment; empty = inherit.
    display_settings: dict[str, str | int] = Field(default_factory=dict, sa_type=JSONB)
