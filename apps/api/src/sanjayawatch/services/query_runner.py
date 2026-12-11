"""The one place that talks to a monitored database.

Every query — explorer, saved question, dashboard card — goes through `run_query`, so the guards
cannot be bypassed: a read-only transaction, a statement timeout, a row cap and a single statement
per call (the extended protocol rejects several statements in one prepare).
"""

import asyncio
import ipaddress
import socket
import time
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from datetime import time as dt_time
from decimal import Decimal
from http import HTTPStatus
from uuid import UUID

import asyncpg

from sanjayawatch.core.errors import AppError
from sanjayawatch.core.settings import get_settings
from sanjayawatch.schemas.connections import (
    Cell,
    ColumnInfo,
    ResultColumn,
    SslMode,
    TableInfo,
)
from sanjayawatch.services.read_only import assert_read_only

APPLICATION_NAME = "sanjayawatch"
SCHEMA_MAX_COLUMNS = 20_000


@dataclass(frozen=True)
class Target:
    host: str
    port: int
    database: str
    username: str
    password: str | None
    ssl_mode: SslMode


@dataclass(frozen=True)
class RawResult:
    columns: list[ResultColumn]
    rows: list[list[Cell]]
    truncated: bool
    duration_ms: int


def _unreachable(detail: str) -> AppError:
    return AppError(
        status=HTTPStatus.BAD_GATEWAY,
        code="connections.unreachable",
        title="Could not connect to the database",
        detail=detail,
    )


async def _assert_allowed_host(host: str) -> None:
    """Refuse link-local targets (which include cloud metadata endpoints)."""
    try:
        infos = await asyncio.get_running_loop().getaddrinfo(host, None, type=socket.SOCK_STREAM)
    except OSError as exc:
        raise _unreachable(f"Host name could not be resolved: {host}") from exc
    for info in infos:
        address = ipaddress.ip_address(info[4][0])
        if address.is_link_local or address.is_multicast or address.is_unspecified:
            raise AppError(
                status=HTTPStatus.BAD_REQUEST,
                code="connections.host_not_allowed",
                title="This host address is not allowed",
            )


async def _connect(target: Target) -> asyncpg.Connection[asyncpg.Record]:
    settings = get_settings()
    await _assert_allowed_host(target.host)
    try:
        return await asyncpg.connect(
            host=target.host,
            port=target.port,
            user=target.username,
            password=target.password,
            database=target.database,
            ssl=target.ssl_mode,
            timeout=settings.connect_timeout_seconds,
            server_settings={
                "application_name": APPLICATION_NAME,
                "default_transaction_read_only": "on",
                "statement_timeout": str(settings.query_timeout_seconds * 1000),
            },
        )
    except TimeoutError as exc:
        raise _unreachable("Timed out while connecting.") from exc
    except (OSError, asyncpg.PostgresError, asyncpg.InterfaceError) as exc:
        raise _unreachable(str(exc) or type(exc).__name__) from exc


def to_cell(value: object) -> Cell:
    """Reduce a database value to something JSON and a chart can hold."""
    if value is None or isinstance(value, (bool, int, str)):
        return value
    if isinstance(value, float):
        return value if value == value and abs(value) != float("inf") else None
    if isinstance(value, Decimal):
        return float(value) if value.is_finite() else None
    if isinstance(value, (datetime, date, dt_time)):
        return value.isoformat()
    if isinstance(value, timedelta):
        return value.total_seconds()
    if isinstance(value, UUID):
        return str(value)
    if isinstance(value, (bytes, bytearray, memoryview)):
        return "\\x" + bytes(value).hex()
    return str(value)


async def run_query(
    target: Target,
    sql: str,
    args: Sequence[object] = (),
    *,
    max_rows: int | None = None,
) -> RawResult:
    assert_read_only(sql)
    settings = get_settings()
    limit = settings.query_max_rows if max_rows is None else max_rows
    connection = await _connect(target)
    started = time.monotonic()
    try:
        async with asyncio.timeout(settings.query_timeout_seconds + 5):
            async with connection.transaction(readonly=True):
                statement = await connection.prepare(sql)
                columns = [
                    ResultColumn(name=attribute.name, type=attribute.type.name)
                    for attribute in statement.get_attributes()
                ]
                cursor = await statement.cursor(*args)
                records = await cursor.fetch(limit + 1)
    except (asyncpg.QueryCanceledError, TimeoutError) as exc:
        raise AppError(
            status=HTTPStatus.GATEWAY_TIMEOUT,
            code="connections.query_timeout",
            title="The query took too long",
            detail=f"Stopped after {settings.query_timeout_seconds} seconds.",
        ) from exc
    except (asyncpg.PostgresError, asyncpg.InterfaceError) as exc:
        raise AppError(
            status=HTTPStatus.BAD_REQUEST,
            code="connections.query_failed",
            title="The database rejected the query",
            detail=str(exc),
        ) from exc
    finally:
        await connection.close(timeout=5)
    truncated = len(records) > limit
    rows = [[to_cell(value) for value in record.values()] for record in records]
    return RawResult(
        columns=columns,
        rows=rows[:limit],
        truncated=truncated,
        duration_ms=int((time.monotonic() - started) * 1000),
    )


async def server_version(target: Target) -> str:
    result = await run_query(target, "select current_setting('server_version')")
    return str(result.rows[0][0])


_SCHEMA_SQL = """
select c.table_schema, c.table_name, t.table_type, c.column_name, c.data_type, c.is_nullable
from information_schema.columns c
join information_schema.tables t using (table_schema, table_name)
where c.table_schema not in ('pg_catalog', 'information_schema')
order by c.table_schema, c.table_name, c.ordinal_position
"""


async def fetch_schema(target: Target) -> list[TableInfo]:
    """Tables, views and their columns — metadata only, never row data."""
    result = await run_query(target, _SCHEMA_SQL, max_rows=SCHEMA_MAX_COLUMNS)
    tables: dict[tuple[str, str], TableInfo] = {}
    for schema_name, table_name, table_type, column_name, data_type, is_nullable in result.rows:
        key = (str(schema_name), str(table_name))
        table = tables.setdefault(
            key,
            TableInfo(
                schema_name=key[0],
                name=key[1],
                kind="view" if table_type == "VIEW" else "table",
                columns=[],
            ),
        )
        table.columns.append(
            ColumnInfo(name=str(column_name), type=str(data_type), is_nullable=is_nullable == "YES")
        )
    return list(tables.values())
