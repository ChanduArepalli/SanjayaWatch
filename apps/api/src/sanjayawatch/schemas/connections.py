"""Source, connection and query-result schemas. Secrets go in, never out."""

from datetime import datetime
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import BaseModel, Field, SecretStr

from sanjayawatch.models import Connection, Source
from sanjayawatch.schemas.variables import HasVariables, Parameters, VariableList

SourceName = Annotated[str, Field(min_length=1, max_length=80, pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$")]
SslMode = Literal["disable", "prefer", "require", "verify-ca", "verify-full"]
type Cell = str | int | float | bool | None


class SourceCreate(BaseModel):
    name: SourceName
    kind: Literal["database"] = "database"
    engine: Literal["postgresql"] = "postgresql"


class SourceUpdate(BaseModel):
    name: SourceName


class SourceRead(BaseModel):
    id: UUID
    name: str
    kind: str
    engine: str

    @classmethod
    def from_row(cls, row: Source) -> Self:
        return cls(id=row.public_id, name=row.name, kind=row.kind, engine=row.engine)


class ConnectionWrite(BaseModel):
    """Create or replace a connection. Omit `password` to keep the stored one."""

    host: Annotated[str, Field(min_length=1, max_length=255)]
    port: Annotated[int, Field(ge=1, le=65535)] = 5432
    database: Annotated[str, Field(min_length=1, max_length=120)]
    username: Annotated[str, Field(min_length=1, max_length=120)]
    password: SecretStr | None = None
    ssl_mode: SslMode = "require"


class ConnectionRead(BaseModel):
    id: UUID
    host: str
    port: int
    database: str
    username: str
    ssl_mode: str
    has_password: bool
    is_primary: bool
    status: str
    last_checked_at: datetime | None
    last_error: str | None

    @classmethod
    def from_row(cls, row: Connection) -> Self:
        return cls(
            id=row.public_id,
            host=row.host,
            port=row.port,
            database=row.database,
            username=row.username,
            ssl_mode=row.ssl_mode,
            has_password=row.password_ciphertext is not None,
            is_primary=row.is_primary,
            status=row.status,
            last_checked_at=row.last_checked_at,
            last_error=row.last_error,
        )


class SourceConnectionRead(BaseModel):
    """A source and what it resolves to in one environment (`null` when not connected)."""

    source: SourceRead
    connection: ConnectionRead | None


class ConnectionTestRead(BaseModel):
    ok: bool
    latency_ms: int
    server_version: str | None = None
    error: str | None = None


class ColumnInfo(BaseModel):
    name: str
    type: str
    is_nullable: bool


class TableInfo(BaseModel):
    schema_name: str
    name: str
    kind: Literal["table", "view"]
    columns: list[ColumnInfo]


class SchemaRead(BaseModel):
    tables: list[TableInfo]


class QueryRequest(HasVariables):
    sql: Annotated[str, Field(min_length=1, max_length=100_000)]
    # Omit to use the environment's primary database.
    source_id: UUID | None = None
    # Declarations for {{variables}} in the SQL, and the values to run with.
    parameters: VariableList = Field(default_factory=list)
    values: Parameters = Field(default_factory=dict)


class ResultColumn(BaseModel):
    name: str
    type: str


class QueryResultRead(BaseModel):
    source: SourceRead
    columns: list[ResultColumn]
    rows: list[list[Cell]]
    row_count: int
    truncated: bool
    duration_ms: int
    fetched_at: datetime
    # True when served from the shared result cache; `fetched_at` is when the database answered.
    cached: bool = False
