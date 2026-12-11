"""Sources, per-environment connections, and running queries through them."""

import hashlib
import time
from collections.abc import Sequence
from http import HTTPStatus
from uuid import UUID

from pydantic import TypeAdapter
from sqlmodel.ext.asyncio.session import AsyncSession

from sanjayawatch.core.crypto import get_secret_box
from sanjayawatch.core.dates import utc_now
from sanjayawatch.core.errors import AppError
from sanjayawatch.models import Connection, Environment, QueryRun, Source, Workspace
from sanjayawatch.repositories import connections as repo
from sanjayawatch.repositories.common import commit, flush, get_by_public_id, not_found
from sanjayawatch.schemas.connections import (
    ConnectionTestRead,
    ConnectionWrite,
    QueryResultRead,
    SchemaRead,
    SourceCreate,
    SourceRead,
    SourceUpdate,
    SslMode,
)
from sanjayawatch.services import audit, query_runner
from sanjayawatch.services.query_runner import Target

_SSL_MODE = TypeAdapter[SslMode](SslMode)


async def list_sources(session: AsyncSession, workspace: Workspace) -> list[Source]:
    return await repo.list_sources(session, workspace.pk)


async def get_source(session: AsyncSession, workspace: Workspace, source_id: UUID) -> Source:
    source = await get_by_public_id(session, Source, source_id)
    if source is None or source.workspace_id != workspace.pk:
        raise not_found("connections", "Source")
    return source


async def create_source(session: AsyncSession, workspace: Workspace, data: SourceCreate) -> Source:
    source = Source(workspace_id=workspace.pk, name=data.name, kind=data.kind, engine=data.engine)
    session.add(source)
    audit.record(session, action="source.created", target=source, workspace_id=workspace.pk)
    await commit(session)
    return source


async def update_source(session: AsyncSession, source: Source, data: SourceUpdate) -> Source:
    source.name = data.name
    session.add(source)
    audit.record(session, action="source.updated", target=source, workspace_id=source.workspace_id)
    await commit(session)
    return source


async def delete_source(session: AsyncSession, source: Source) -> None:
    audit.record(
        session,
        action="source.deleted",
        target=source,
        workspace_id=source.workspace_id,
        detail={"name": source.name},
    )
    await session.delete(source)
    await commit(session)


async def list_environment_connections(
    session: AsyncSession, workspace: Workspace, environment: Environment
) -> list[tuple[Source, Connection | None]]:
    connections = {c.source_id: c for c in await repo.list_connections(session, environment.pk)}
    sources = await repo.list_sources(session, workspace.pk)
    return [(source, connections.get(source.pk)) for source in sources]


async def get_connection(
    session: AsyncSession, environment: Environment, source: Source
) -> Connection:
    connection = await repo.get_connection(session, environment.pk, source.pk)
    if connection is None:
        raise AppError(
            status=HTTPStatus.NOT_FOUND,
            code="connections.not_connected",
            title="Source is not connected in this environment",
            detail=f"Add a connection for '{source.name}' in '{environment.name}'.",
        )
    return connection


async def upsert_connection(
    session: AsyncSession, environment: Environment, source: Source, data: ConnectionWrite
) -> Connection:
    connection = await repo.get_connection(session, environment.pk, source.pk)
    created = connection is None
    if connection is None:
        has_primary = await repo.get_primary(session, environment.pk) is not None
        connection = Connection(
            source_id=source.pk,
            environment_id=environment.pk,
            host=data.host,
            database=data.database,
            username=data.username,
            is_primary=not has_primary,
        )
    connection.host = data.host
    connection.port = data.port
    connection.database = data.database
    connection.username = data.username
    connection.ssl_mode = data.ssl_mode
    connection.status = "unknown"
    connection.last_error = None
    detail = {"environment": environment.name}
    if data.password is not None:
        connection.password_ciphertext = get_secret_box().encrypt(
            data.password.get_secret_value(), context=connection.public_id.bytes
        )
        detail["credentials"] = "rotated"
    session.add(connection)
    audit.record(
        session,
        action="connection.created" if created else "connection.updated",
        target=connection,
        workspace_id=source.workspace_id,
        detail=detail,
    )
    await commit(session)
    return connection


async def delete_connection(session: AsyncSession, source: Source, connection: Connection) -> None:
    audit.record(
        session, action="connection.deleted", target=connection, workspace_id=source.workspace_id
    )
    await session.delete(connection)
    await commit(session)


async def set_primary(
    session: AsyncSession, environment: Environment, source: Source, connection: Connection
) -> Connection:
    await repo.clear_primary(session, environment.pk)
    await flush(session)
    connection.is_primary = True
    session.add(connection)
    audit.record(
        session,
        action="connection.primary_changed",
        target=connection,
        workspace_id=source.workspace_id,
        detail={"environment": environment.name},
    )
    await commit(session)
    await session.refresh(connection)
    return connection


async def resolve(
    session: AsyncSession, workspace: Workspace, environment: Environment, source_id: UUID | None
) -> tuple[Source, Connection]:
    """The connection a query should use: the named source, or the environment's primary."""
    if source_id is not None:
        source = await get_source(session, workspace, source_id)
        return source, await get_connection(session, environment, source)
    return await resolve_primary(session, environment)


async def resolve_primary(
    session: AsyncSession, environment: Environment
) -> tuple[Source, Connection]:
    connection = await repo.get_primary(session, environment.pk)
    source = None if connection is None else await repo.get_source(session, connection.source_id)
    if connection is None or source is None:
        raise AppError(
            status=HTTPStatus.NOT_FOUND,
            code="connections.no_primary",
            title="This environment has no primary database",
            detail=f"Connect a database in '{environment.name}' and set it as primary.",
        )
    return source, connection


def to_target(connection: Connection) -> Target:
    password: str | None = None
    if connection.password_ciphertext is not None:
        try:
            password = get_secret_box().decrypt(
                connection.password_ciphertext, context=connection.public_id.bytes
            )
        except ValueError as exc:
            raise AppError(
                status=HTTPStatus.SERVICE_UNAVAILABLE,
                code="connections.secret_unreadable",
                title="The stored password cannot be decrypted",
                detail="The secrets master key has changed. Enter the password again.",
            ) from exc
    return Target(
        host=connection.host,
        port=connection.port,
        database=connection.database,
        username=connection.username,
        password=password,
        ssl_mode=_SSL_MODE.validate_python(connection.ssl_mode),
    )


async def test_connection(session: AsyncSession, connection: Connection) -> ConnectionTestRead:
    started = time.monotonic()
    version: str | None = None
    error: str | None = None
    try:
        version = await query_runner.server_version(to_target(connection))
    except AppError as exc:
        error = exc.detail or exc.title
    connection.status = "ok" if error is None else "failing"
    connection.last_error = None if error is None else error[:500]
    connection.last_checked_at = utc_now()
    session.add(connection)
    await commit(session)
    return ConnectionTestRead(
        ok=error is None,
        latency_ms=int((time.monotonic() - started) * 1000),
        server_version=version,
        error=error,
    )


async def get_schema(connection: Connection) -> SchemaRead:
    return SchemaRead(tables=await query_runner.fetch_schema(to_target(connection)))


async def execute(
    session: AsyncSession,
    *,
    workspace: Workspace,
    environment: Environment,
    source: Source,
    connection: Connection,
    sql: str,
    origin: str,
    args: Sequence[object] = (),
) -> QueryResultRead:
    """Run a query through the query runner and write its audit row, whatever the outcome."""
    run = QueryRun(
        workspace_id=workspace.pk,
        environment_id=environment.pk,
        source_id=source.pk,
        origin=origin,
        query_hash=hashlib.sha256(sql.encode()).hexdigest(),
        status="ok",
    )
    started = time.monotonic()
    try:
        result = await query_runner.run_query(to_target(connection), sql, args)
    except AppError as exc:
        run.status = "failed"
        run.error_code = exc.code
        run.duration_ms = int((time.monotonic() - started) * 1000)
        session.add(run)
        await commit(session)
        raise
    run.duration_ms = result.duration_ms
    run.row_count = len(result.rows)
    session.add(run)
    await commit(session)
    return QueryResultRead(
        source=SourceRead.from_row(source),
        columns=result.columns,
        rows=result.rows,
        row_count=len(result.rows),
        truncated=result.truncated,
        duration_ms=result.duration_ms,
        fetched_at=utc_now(),
    )
