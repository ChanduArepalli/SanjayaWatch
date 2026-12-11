"""Append-only record of configuration changes."""

from uuid import UUID

from sqlalchemy import BigInteger
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field

from sanjayawatch.models.base import BaseTable


class AuditEvent(BaseTable, table=True):
    __tablename__ = "audit_events"

    workspace_id: int | None = Field(
        default=None,
        foreign_key="workspaces.id",
        index=True,
        ondelete="SET NULL",
        sa_type=BigInteger,
    )
    actor: str = Field(max_length=120)
    action: str = Field(max_length=80, index=True)
    target_kind: str = Field(max_length=40)
    target_public_id: UUID
    detail: dict[str, str] = Field(default_factory=dict, sa_type=JSONB)
