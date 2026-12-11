"""Saved questions and the dashboards that show them."""

from sqlalchemy import BigInteger, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field

from sanjayawatch.models.base import BaseTable

type JsonObject = dict[str, object]
type JsonList = list[dict[str, str | bool | None]]


class Question(BaseTable, table=True):
    """A saved SQL query with how to draw it and how often to refresh it."""

    __tablename__ = "questions"

    workspace_id: int = Field(
        foreign_key="workspaces.id", index=True, ondelete="CASCADE", sa_type=BigInteger
    )
    # NULL means "the primary database of whichever environment is selected".
    source_id: int | None = Field(
        default=None, foreign_key="sources.id", index=True, ondelete="RESTRICT", sa_type=BigInteger
    )
    name: str = Field(max_length=160)
    description: str | None = Field(default=None, max_length=500)
    query: str = Field(sa_type=Text)
    visualisation: JsonObject = Field(default_factory=dict, sa_type=JSONB)
    refresh_seconds: int | None = Field(default=None)
    # Declared {{variables}}: name, type, label, default, required.
    parameters: JsonList = Field(default_factory=list, sa_type=JSONB)


class Dashboard(BaseTable, table=True):
    __tablename__ = "dashboards"

    workspace_id: int = Field(
        foreign_key="workspaces.id", index=True, ondelete="CASCADE", sa_type=BigInteger
    )
    name: str = Field(max_length=160)
    description: str | None = Field(default=None, max_length=500)
    # Filters shown above the cards: id, label, type, default.
    filters: JsonList = Field(default_factory=list, sa_type=JSONB)
    # When set, every card refreshes on this interval instead of its query's own.
    refresh_seconds: int | None = Field(default=None)


class DashboardPage(BaseTable, table=True):
    __tablename__ = "dashboard_pages"

    dashboard_id: int = Field(
        foreign_key="dashboards.id", index=True, ondelete="CASCADE", sa_type=BigInteger
    )
    name: str = Field(max_length=120)
    position: int = Field(default=0)


class Card(BaseTable, table=True):
    """A question, text, heading or link placed on a page of the 12-column grid."""

    __tablename__ = "cards"

    page_id: int = Field(
        foreign_key="dashboard_pages.id", index=True, ondelete="CASCADE", sa_type=BigInteger
    )
    question_id: int | None = Field(
        default=None,
        foreign_key="questions.id",
        index=True,
        ondelete="RESTRICT",
        sa_type=BigInteger,
    )
    kind: str = Field(default="question", max_length=20)
    title: str | None = Field(default=None, max_length=160)
    body: str | None = Field(default=None, sa_type=Text)
    url: str | None = Field(default=None, max_length=2000)
    # Dashboard filter id -> the question variable it sets. Unlisted filters connect to a
    # variable of the same name.
    parameter_mappings: dict[str, str] = Field(default_factory=dict, sa_type=JSONB)
    layout: dict[str, int] = Field(default_factory=dict, sa_type=JSONB)
    # Per-card override of the question's visualisation; NULL uses the question's own.
    visualisation: JsonObject | None = Field(default=None, sa_type=JSONB)
