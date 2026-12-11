"""Log sources and the parsed datasets produced from them.

Phase 1 (upload slice): a ``LogSource`` with ``engine="upload"`` owns one or more ``LogDataset``
rows, each recording a parsed upload stored under the media directory (raw file + Parquet). The SSH
ingestion tables (``log_entries``, ``log_offsets``) arrive with the SSH phase.
"""

from sqlalchemy import BigInteger
from sqlmodel import Field

from sanjayawatch.models.base import BaseTable


class LogSource(BaseTable, table=True):
    """A named place logs come from. ``engine`` is ``upload`` (files uploaded into SanjayaWatch) or
    ``ssh`` (a file on a host, resolved per environment)."""

    __tablename__ = "log_sources"

    workspace_id: int = Field(
        foreign_key="workspaces.id", index=True, ondelete="CASCADE", sa_type=BigInteger
    )
    name: str = Field(max_length=120)
    engine: str = Field(default="upload", max_length=20)
    # The default log format for this source: a preset name (combined/common) or a format string.
    format: str = Field(default="combined", max_length=2000)


class LogDataset(BaseTable, table=True):
    """One parsed capture — an upload or a saved tail snapshot — stored under media."""

    __tablename__ = "log_datasets"

    log_source_id: int = Field(
        foreign_key="log_sources.id", index=True, ondelete="CASCADE", sa_type=BigInteger
    )
    # Null for uploads; set for a snapshot captured from a specific environment's SSH source.
    environment_id: int | None = Field(
        default=None, foreign_key="environments.id", ondelete="CASCADE", sa_type=BigInteger
    )
    name: str = Field(max_length=255)
    format: str = Field(default="combined", max_length=2000)
    raw_path: str = Field(max_length=1024)
    parquet_path: str = Field(max_length=1024)
    rows: int = Field(default=0)
    parsed_rows: int = Field(default=0)
    unparsed_rows: int = Field(default=0)
    bytes: int = Field(default=0)
