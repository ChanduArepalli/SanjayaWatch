"""Named sources, their per-environment connections, and the query audit."""

from datetime import datetime

from sqlalchemy import BigInteger, Index, UniqueConstraint, text
from sqlmodel import Field

from sanjayawatch.models.base import BaseTable, UTCDateTime


class Source(BaseTable, table=True):
    """A name such as `main-db` that questions refer to; resolved per environment."""

    __tablename__ = "sources"
    __table_args__ = (UniqueConstraint("workspace_id", "name", name="uq_sources_name"),)

    workspace_id: int = Field(
        foreign_key="workspaces.id", index=True, ondelete="CASCADE", sa_type=BigInteger
    )
    name: str = Field(max_length=80)
    kind: str = Field(default="database", max_length=20)
    engine: str = Field(default="postgresql", max_length=20)


class Connection(BaseTable, table=True):
    """The real endpoint behind a source in one environment."""

    __tablename__ = "connections"
    __table_args__ = (
        UniqueConstraint("source_id", "environment_id", name="uq_connections_source_environment"),
        Index(
            "uq_connections_primary_per_environment",
            "environment_id",
            unique=True,
            postgresql_where=text("is_primary"),
        ),
    )

    source_id: int = Field(
        foreign_key="sources.id", index=True, ondelete="CASCADE", sa_type=BigInteger
    )
    environment_id: int = Field(
        foreign_key="environments.id", index=True, ondelete="CASCADE", sa_type=BigInteger
    )
    host: str = Field(max_length=255)
    port: int = Field(default=5432)
    database: str = Field(max_length=120)
    username: str = Field(max_length=120)
    ssl_mode: str = Field(default="require", max_length=20)
    password_ciphertext: bytes | None = Field(default=None)
    is_primary: bool = Field(default=False)
    status: str = Field(default="unknown", max_length=20)
    last_checked_at: datetime | None = Field(default=None, sa_type=UTCDateTime)
    last_error: str | None = Field(default=None, max_length=500)


class QueryRun(BaseTable, table=True):
    """One row per query sent to a monitored database. The query text is not stored."""

    __tablename__ = "query_runs"

    workspace_id: int = Field(
        foreign_key="workspaces.id", index=True, ondelete="CASCADE", sa_type=BigInteger
    )
    environment_id: int = Field(
        foreign_key="environments.id", index=True, ondelete="CASCADE", sa_type=BigInteger
    )
    source_id: int = Field(
        foreign_key="sources.id", index=True, ondelete="CASCADE", sa_type=BigInteger
    )
    origin: str = Field(max_length=20)
    query_hash: str = Field(max_length=64)
    duration_ms: int = Field(default=0)
    row_count: int = Field(default=0)
    status: str = Field(max_length=20)
    error_code: str | None = Field(default=None, max_length=80)
