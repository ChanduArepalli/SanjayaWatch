"""Workspaces and environments."""

from http import HTTPStatus

from fastapi import APIRouter, Depends

from sanjayawatch.core.actor import bind_actor
from sanjayawatch.core.db import SessionDep
from sanjayawatch.routers.deps import EnvironmentDep, WorkspaceDep, problems
from sanjayawatch.schemas.workspaces import (
    EnvironmentCreate,
    EnvironmentRead,
    EnvironmentUpdate,
    WorkspaceCreate,
    WorkspaceRead,
    WorkspaceUpdate,
)
from sanjayawatch.services import workspaces as service

router = APIRouter(
    prefix="/api/v1/workspaces", tags=["workspaces"], dependencies=[Depends(bind_actor)]
)


@router.get("", response_model=list[WorkspaceRead], summary="List workspaces")
async def list_workspaces(session: SessionDep) -> list[WorkspaceRead]:
    return [WorkspaceRead.from_row(row) for row in await service.list_workspaces(session)]


@router.post(
    "",
    response_model=WorkspaceRead,
    status_code=HTTPStatus.CREATED,
    summary="Create a workspace",
    responses=problems(409),
)
async def create_workspace(data: WorkspaceCreate, session: SessionDep) -> WorkspaceRead:
    return WorkspaceRead.from_row(await service.create_workspace(session, data))


@router.get(
    "/{workspace_id}",
    response_model=WorkspaceRead,
    summary="Read a workspace",
    responses=problems(404),
)
async def read_workspace(workspace: WorkspaceDep) -> WorkspaceRead:
    return WorkspaceRead.from_row(workspace)


@router.patch(
    "/{workspace_id}",
    response_model=WorkspaceRead,
    summary="Rename a workspace",
    responses=problems(404),
)
async def update_workspace(
    data: WorkspaceUpdate, workspace: WorkspaceDep, session: SessionDep
) -> WorkspaceRead:
    return WorkspaceRead.from_row(await service.update_workspace(session, workspace, data))


@router.delete(
    "/{workspace_id}",
    status_code=HTTPStatus.NO_CONTENT,
    summary="Delete a workspace and everything in it",
    responses=problems(404),
)
async def delete_workspace(workspace: WorkspaceDep, session: SessionDep) -> None:
    await service.delete_workspace(session, workspace)


@router.get(
    "/{workspace_id}/environments",
    response_model=list[EnvironmentRead],
    summary="List the environments of a workspace",
    responses=problems(404),
)
async def list_environments(workspace: WorkspaceDep, session: SessionDep) -> list[EnvironmentRead]:
    rows = await service.list_environments(session, workspace)
    return [EnvironmentRead.from_row(row) for row in rows]


@router.post(
    "/{workspace_id}/environments",
    response_model=EnvironmentRead,
    status_code=HTTPStatus.CREATED,
    summary="Add an environment",
    responses=problems(404, 409),
)
async def create_environment(
    data: EnvironmentCreate, workspace: WorkspaceDep, session: SessionDep
) -> EnvironmentRead:
    return EnvironmentRead.from_row(await service.create_environment(session, workspace, data))


@router.patch(
    "/{workspace_id}/environments/{environment_id}",
    response_model=EnvironmentRead,
    summary="Update an environment",
    responses=problems(404),
)
async def update_environment(
    data: EnvironmentUpdate,
    workspace: WorkspaceDep,
    environment: EnvironmentDep,
    session: SessionDep,
) -> EnvironmentRead:
    row = await service.update_environment(session, workspace, environment, data)
    return EnvironmentRead.from_row(row)


@router.delete(
    "/{workspace_id}/environments/{environment_id}",
    status_code=HTTPStatus.NO_CONTENT,
    summary="Delete an environment and its connections",
    responses=problems(404),
)
async def delete_environment(
    workspace: WorkspaceDep, environment: EnvironmentDep, session: SessionDep
) -> None:
    await service.delete_environment(session, workspace, environment)
