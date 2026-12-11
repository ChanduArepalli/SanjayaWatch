"""Log sources and parsed datasets: CRUD, upload-and-parse, and DuckDB query."""

import re
from functools import partial
from pathlib import Path
from uuid import UUID

import anyio
from sqlmodel.ext.asyncio.session import AsyncSession

from sanjayawatch.core.errors import AppError
from sanjayawatch.core.settings import get_settings
from sanjayawatch.models import LogDataset, LogSource, Workspace
from sanjayawatch.repositories import log_streams as repo
from sanjayawatch.repositories.common import commit, get_by_public_id, not_found
from sanjayawatch.schemas.log_streams import (
    LogDatasetRead,
    LogQueryResult,
    LogSourceCreate,
    LogSourceRead,
    LogSourceUpdate,
)
from sanjayawatch.services import audit
from sanjayawatch.services.log_duckdb import query_dataset as duckdb_query
from sanjayawatch.services.log_duckdb import write_parquet
from sanjayawatch.services.log_parsing import ParsedLogs, parse_lines

_UNSAFE = re.compile(r"[^A-Za-z0-9._-]+")


def _media_root() -> Path:
    return Path(get_settings().media_dir)


def _safe_name(name: str) -> str:
    cleaned = _UNSAFE.sub("_", name).strip("._") or "logfile"
    return cleaned[:200]


def _source_read(source: LogSource) -> LogSourceRead:
    return LogSourceRead(
        id=source.public_id,
        name=source.name,
        engine=source.engine,
        format=source.format,
        updated_at=source.updated_at,
    )


def _store_and_parse(
    raw_path: Path, parquet_path: Path, content: bytes, fmt: str
) -> ParsedLogs:
    """Blocking: write the raw file, parse it, and write the Parquet. Run in a worker thread."""
    raw_path.parent.mkdir(parents=True, exist_ok=True)
    raw_path.write_bytes(content)
    text = content.decode("utf-8", errors="replace")
    parsed = parse_lines(fmt, text.splitlines())
    write_parquet(parsed, parquet_path)
    return parsed


def _dataset_read(dataset: LogDataset) -> LogDatasetRead:
    return LogDatasetRead(
        id=dataset.public_id,
        name=dataset.name,
        format=dataset.format,
        rows=dataset.rows,
        parsed_rows=dataset.parsed_rows,
        unparsed_rows=dataset.unparsed_rows,
        bytes=dataset.bytes,
        created_at=dataset.created_at,
    )


async def list_sources(session: AsyncSession, workspace: Workspace) -> list[LogSourceRead]:
    return [_source_read(s) for s in await repo.list_sources(session, workspace.pk)]


async def get_source(session: AsyncSession, workspace: Workspace, source_id: UUID) -> LogSource:
    source = await get_by_public_id(session, LogSource, source_id)
    if source is None or source.workspace_id != workspace.pk:
        raise not_found("log_streams", "Log source")
    return source


async def create_source(
    session: AsyncSession, workspace: Workspace, data: LogSourceCreate
) -> LogSourceRead:
    source = LogSource(
        workspace_id=workspace.pk, name=data.name, engine=data.engine, format=data.format
    )
    session.add(source)
    audit.record(session, action="log_source.created", target=source, workspace_id=workspace.pk)
    await commit(session)
    return _source_read(source)


async def update_source(
    session: AsyncSession, workspace: Workspace, source: LogSource, data: LogSourceUpdate
) -> LogSourceRead:
    if data.name is not None:
        source.name = data.name
    if data.format is not None:
        source.format = data.format
    session.add(source)
    audit.record(session, action="log_source.updated", target=source, workspace_id=workspace.pk)
    await commit(session)
    return _source_read(source)


async def delete_source(session: AsyncSession, workspace: Workspace, source: LogSource) -> None:
    audit.record(session, action="log_source.deleted", target=source, workspace_id=workspace.pk)
    await session.delete(source)
    await commit(session)


async def list_datasets(
    session: AsyncSession, source: LogSource
) -> list[LogDatasetRead]:
    return [_dataset_read(d) for d in await repo.list_datasets(session, source.pk)]


async def get_dataset(
    session: AsyncSession, workspace: Workspace, dataset_id: UUID
) -> LogDataset:
    dataset = await get_by_public_id(session, LogDataset, dataset_id)
    if dataset is None:
        raise not_found("log_streams", "Log dataset")
    source = await session.get(LogSource, dataset.log_source_id)
    if source is None or source.workspace_id != workspace.pk:
        raise not_found("log_streams", "Log dataset")
    return dataset


async def upload(
    session: AsyncSession,
    workspace: Workspace,
    source: LogSource,
    *,
    filename: str,
    content: bytes,
    format_override: str | None = None,
) -> LogDatasetRead:
    """Save the raw upload under the media directory, parse it with the source's format, write the
    parsed rows to Parquet, and record a dataset."""
    max_bytes = get_settings().log_upload_max_bytes
    if len(content) > max_bytes:
        raise AppError(
            status=413,
            code="log_streams.upload_too_large",
            title="File too large",
            detail=f"The log file is larger than the {max_bytes // (1024 * 1024)} MB limit.",
        )
    if not content.strip():
        raise AppError(
            status=422,
            code="log_streams.upload_empty",
            title="Empty file",
            detail="The uploaded file has no content.",
        )

    fmt = format_override or source.format
    base = _media_root() / "logs" / str(source.public_id)
    safe = _safe_name(filename)

    dataset = LogDataset(
        log_source_id=source.pk,
        name=safe,
        format=fmt,
        raw_path="",
        parquet_path="",
        bytes=len(content),
    )
    session.add(dataset)
    await session.flush()  # assign public_id/id for the paths

    raw_path = base / "raw" / f"{dataset.public_id}_{safe}"
    parquet_path = base / "parsed" / f"{dataset.public_id}.parquet"

    # File writes and parsing are blocking and CPU-bound; keep them off the event loop.
    parsed = await anyio.to_thread.run_sync(
        partial(_store_and_parse, raw_path, parquet_path, content, fmt)
    )

    dataset.raw_path = str(raw_path)
    dataset.parquet_path = str(parquet_path)
    dataset.rows = parsed.total
    dataset.parsed_rows = parsed.parsed
    dataset.unparsed_rows = parsed.unparsed
    session.add(dataset)
    audit.record(session, action="log_dataset.uploaded", target=dataset, workspace_id=workspace.pk)
    await commit(session)
    return _dataset_read(dataset)


async def run_query(
    session: AsyncSession, workspace: Workspace, dataset: LogDataset, sql: str
) -> LogQueryResult:
    path = Path(dataset.parquet_path)
    cap = get_settings().query_max_rows
    if not await anyio.to_thread.run_sync(path.exists):
        raise AppError(
            status=404,
            code="log_streams.dataset_missing",
            title="Dataset file missing",
            detail="The parsed file for this dataset is no longer on disk.",
        )
    result = await anyio.to_thread.run_sync(partial(duckdb_query, path, sql, row_cap=cap))
    return LogQueryResult(columns=result["columns"], rows=result["rows"])
