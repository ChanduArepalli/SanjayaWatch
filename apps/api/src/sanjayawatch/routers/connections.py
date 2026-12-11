"""Sources, per-environment connections, and ad-hoc queries."""

from http import HTTPStatus

from fastapi import APIRouter, Depends

from sanjayawatch.core.actor import bind_actor
from sanjayawatch.core.db import SessionDep
from sanjayawatch.routers.deps import EnvironmentDep, SourceDep, WorkspaceDep, problems
from sanjayawatch.schemas.connections import (
    ConnectionRead,
    ConnectionTestRead,
    ConnectionWrite,
    QueryRequest,
    QueryResultRead,
    SchemaRead,
    SourceConnectionRead,
    SourceCreate,
    SourceRead,
    SourceUpdate,
)
from sanjayawatch.services import connections as service
from sanjayawatch.services import snippets as snippets_service
from sanjayawatch.services import sql_template

router = APIRouter(
    prefix="/api/v1/workspaces/{workspace_id}",
    tags=["connections"],
    dependencies=[Depends(bind_actor)],
)
ENV = "/environments/{environment_id}"
CONNECTION = ENV + "/connections/{source_id}"


@router.get(
    "/sources",
    response_model=list[SourceRead],
    summary="List sources",
    responses=problems(404),
)
async def list_sources(workspace: WorkspaceDep, session: SessionDep) -> list[SourceRead]:
    return [SourceRead.from_row(row) for row in await service.list_sources(session, workspace)]


@router.post(
    "/sources",
    response_model=SourceRead,
    status_code=HTTPStatus.CREATED,
    summary="Create a source",
    responses=problems(404, 409),
)
async def create_source(
    data: SourceCreate, workspace: WorkspaceDep, session: SessionDep
) -> SourceRead:
    return SourceRead.from_row(await service.create_source(session, workspace, data))


@router.patch(
    "/sources/{source_id}",
    response_model=SourceRead,
    summary="Rename a source",
    responses=problems(404, 409),
)
async def update_source(data: SourceUpdate, source: SourceDep, session: SessionDep) -> SourceRead:
    return SourceRead.from_row(await service.update_source(session, source, data))


@router.delete(
    "/sources/{source_id}",
    status_code=HTTPStatus.NO_CONTENT,
    summary="Delete a source and its connections",
    responses=problems(404, 409),
)
async def delete_source(source: SourceDep, session: SessionDep) -> None:
    await service.delete_source(session, source)


@router.get(
    ENV + "/connections",
    response_model=list[SourceConnectionRead],
    summary="Every source and its connection in this environment",
    responses=problems(404),
)
async def list_connections(
    workspace: WorkspaceDep, environment: EnvironmentDep, session: SessionDep
) -> list[SourceConnectionRead]:
    rows = await service.list_environment_connections(session, workspace, environment)
    return [
        SourceConnectionRead(
            source=SourceRead.from_row(source),
            connection=None if connection is None else ConnectionRead.from_row(connection),
        )
        for source, connection in rows
    ]


@router.put(
    CONNECTION,
    response_model=ConnectionRead,
    summary="Create or replace the connection of a source in this environment",
    responses=problems(404, 503),
)
async def upsert_connection(
    data: ConnectionWrite, environment: EnvironmentDep, source: SourceDep, session: SessionDep
) -> ConnectionRead:
    row = await service.upsert_connection(session, environment, source, data)
    return ConnectionRead.from_row(row)


@router.delete(
    CONNECTION,
    status_code=HTTPStatus.NO_CONTENT,
    summary="Remove a connection",
    responses=problems(404),
)
async def delete_connection(
    environment: EnvironmentDep, source: SourceDep, session: SessionDep
) -> None:
    connection = await service.get_connection(session, environment, source)
    await service.delete_connection(session, source, connection)


@router.post(
    CONNECTION + "/test",
    response_model=ConnectionTestRead,
    summary="Test a saved connection",
    responses=problems(404),
)
async def test_connection(
    environment: EnvironmentDep, source: SourceDep, session: SessionDep
) -> ConnectionTestRead:
    connection = await service.get_connection(session, environment, source)
    return await service.test_connection(session, connection)


@router.post(
    CONNECTION + "/primary",
    response_model=ConnectionRead,
    summary="Make this the primary database of the environment",
    responses=problems(404),
)
async def set_primary(
    environment: EnvironmentDep, source: SourceDep, session: SessionDep
) -> ConnectionRead:
    connection = await service.get_connection(session, environment, source)
    row = await service.set_primary(session, environment, source, connection)
    return ConnectionRead.from_row(row)


@router.get(
    CONNECTION + "/schema",
    response_model=SchemaRead,
    summary="Tables, views and columns of the connected database",
    responses=problems(400, 404, 502, 504),
)
async def read_schema(
    environment: EnvironmentDep, source: SourceDep, session: SessionDep
) -> SchemaRead:
    connection = await service.get_connection(session, environment, source)
    return await service.get_schema(connection)


@router.post(
    ENV + "/queries",
    response_model=QueryResultRead,
    summary="Run a read-only SQL query (primary database unless a source is given)",
    responses=problems(400, 404, 422, 502, 504),
)
async def run_query(
    data: QueryRequest, workspace: WorkspaceDep, environment: EnvironmentDep, session: SessionDep
) -> QueryResultRead:
    source, connection = await service.resolve(session, workspace, environment, data.source_id)
    expanded = await snippets_service.expand(session, workspace.pk, data.sql)
    rendered = sql_template.render(
        expanded, [p.to_variable() for p in data.parameters], data.values
    )
    return await service.execute(
        session,
        workspace=workspace,
        environment=environment,
        source=source,
        connection=connection,
        sql=rendered.sql,
        args=rendered.args,
        origin="explorer",
    )
