"""Path-parameter loaders shared by the routers. Each one returns 404 for anything out of scope."""

from typing import Annotated
from uuid import UUID

from fastapi import Depends

from sanjayawatch.core.db import SessionDep
from sanjayawatch.core.errors import ProblemDetail
from sanjayawatch.models import Environment, Source, Workspace
from sanjayawatch.services import connections as connections_service
from sanjayawatch.services import workspaces as service

type Responses = dict[int | str, dict[str, type[ProblemDetail] | str]]


def problems(*statuses: int) -> Responses:
    """OpenAPI error responses (RFC 9457) for a route."""
    return {status: {"model": ProblemDetail} for status in (*statuses, 422)}


async def load_workspace(workspace_id: UUID, session: SessionDep) -> Workspace:
    return await service.get_workspace(session, workspace_id)


WorkspaceDep = Annotated[Workspace, Depends(load_workspace)]


async def load_environment(
    environment_id: UUID, workspace: WorkspaceDep, session: SessionDep
) -> Environment:
    return await service.get_environment(session, workspace, environment_id)


EnvironmentDep = Annotated[Environment, Depends(load_environment)]


async def load_source(source_id: UUID, workspace: WorkspaceDep, session: SessionDep) -> Source:
    return await connections_service.get_source(session, workspace, source_id)


SourceDep = Annotated[Source, Depends(load_source)]
