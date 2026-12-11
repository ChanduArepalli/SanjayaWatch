"""Columns every table shares: bigint id, external UUIDv7, timestamps."""

from datetime import datetime
from uuid import UUID, uuid7

from sqlalchemy import BigInteger, DateTime
from sqlalchemy.types import TypeDecorator
from sqlmodel import Field, SQLModel

from sanjayawatch.core.dates import utc_now


class UTCDateTime(TypeDecorator[datetime]):
    """timestamptz column."""

    impl = DateTime(timezone=True)
    cache_ok = True


class BaseTable(SQLModel):
    id: int | None = Field(default=None, primary_key=True, sa_type=BigInteger)
    public_id: UUID = Field(default_factory=uuid7, unique=True, index=True)
    created_at: datetime = Field(default_factory=utc_now, sa_type=UTCDateTime)
    updated_at: datetime = Field(
        default_factory=utc_now, sa_type=UTCDateTime, sa_column_kwargs={"onupdate": utc_now}
    )

    @property
    def pk(self) -> int:
        """The database id of a row that has been flushed."""
        if self.id is None:
            raise RuntimeError(f"{type(self).__name__} has not been saved yet")
        return self.id
