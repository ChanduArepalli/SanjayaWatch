"""Log sources, uploads and DuckDB queries over parsed datasets."""

from http import HTTPStatus
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, UploadFile

from sanjayawatch.core.actor import bind_actor
from sanjayawatch.core.db import SessionDep
from sanjayawatch.routers.deps import WorkspaceDep, problems
from sanjayawatch.schemas.log_streams import (
    LogDatasetRead,
    LogQuery,
    LogQueryResult,
    LogSourceCreate,
    LogSourceRead,
    LogSourceUpdate,
)
from sanjayawatch.services import log_streams as service

router = APIRouter(
    prefix="/api/v1/workspaces/{workspace_id}",
    tags=["log-streams"],
    dependencies=[Depends(bind_actor)],
)
SOURCE = "/log-sources/{source_id}"


@router.get("/log-sources", response_model=list[LogSourceRead], summary="List log sources")
async def list_sources(workspace: WorkspaceDep, session: SessionDep) -> list[LogSourceRead]:
    return await service.list_sources(session, workspace)


@router.post(
    "/log-sources",
    response_model=LogSourceRead,
    status_code=HTTPStatus.CREATED,
    summary="Create a log source",
    responses=problems(404, 422),
)
async def create_source(
    data: LogSourceCreate, workspace: WorkspaceDep, session: SessionDep
) -> LogSourceRead:
    return await service.create_source(session, workspace, data)


@router.patch(SOURCE, response_model=LogSourceRead, summary="Update", responses=problems(404))
async def update_source(
    source_id: UUID, data: LogSourceUpdate, workspace: WorkspaceDep, session: SessionDep
) -> LogSourceRead:
    source = await service.get_source(session, workspace, source_id)
    return await service.update_source(session, workspace, source, data)


@router.delete(
    SOURCE, status_code=HTTPStatus.NO_CONTENT, summary="Delete", responses=problems(404)
)
async def delete_source(source_id: UUID, workspace: WorkspaceDep, session: SessionDep) -> None:
    source = await service.get_source(session, workspace, source_id)
    await service.delete_source(session, workspace, source)


@router.post(
    SOURCE + "/upload",
    response_model=LogDatasetRead,
    status_code=HTTPStatus.CREATED,
    summary="Upload a log file and parse it into a dataset",
    responses=problems(404, 413, 422),
)
async def upload(
    source_id: UUID,
    workspace: WorkspaceDep,
    session: SessionDep,
    file: Annotated[UploadFile, File()],
    format: Annotated[str | None, Form()] = None,
) -> LogDatasetRead:
    source = await service.get_source(session, workspace, source_id)
    content = await file.read()
    return await service.upload(
        session,
        workspace,
        source,
        filename=file.filename or "logfile",
        content=content,
        format_override=format,
    )


@router.get(
    SOURCE + "/datasets",
    response_model=list[LogDatasetRead],
    summary="List parsed datasets for a source",
    responses=problems(404),
)
async def list_datasets(
    source_id: UUID, workspace: WorkspaceDep, session: SessionDep
) -> list[LogDatasetRead]:
    source = await service.get_source(session, workspace, source_id)
    return await service.list_datasets(session, source)


@router.post(
    "/log-datasets/{dataset_id}/query",
    response_model=LogQueryResult,
    summary="Run read-only SQL over a parsed dataset (DuckDB)",
    responses=problems(404, 422),
)
async def query_dataset(
    dataset_id: UUID, data: LogQuery, workspace: WorkspaceDep, session: SessionDep
) -> LogQueryResult:
    dataset = await service.get_dataset(session, workspace, dataset_id)
    return await service.run_query(session, workspace, dataset, data.sql)
