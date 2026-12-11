"""Reusable SQL snippets, referenced inside a query as {{snippet: name}} and expanded at run."""

from sqlalchemy import BigInteger, Text, UniqueConstraint
from sqlmodel import Field

from sanjayawatch.models.base import BaseTable


class Snippet(BaseTable, table=True):
    """A named SQL fragment stored once. Editing it updates every query that references it."""

    __tablename__ = "snippets"
    __table_args__ = (UniqueConstraint("workspace_id", "name", name="uq_snippets_name"),)

    workspace_id: int = Field(
        foreign_key="workspaces.id", index=True, ondelete="CASCADE", sa_type=BigInteger
    )
    name: str = Field(max_length=120, index=True)
    description: str | None = Field(default=None, max_length=500)
    content: str = Field(sa_type=Text)
