"""Workspaces and their environments."""

import re
from uuid import UUID

from sqlmodel.ext.asyncio.session import AsyncSession

from sanjayawatch.models import Environment, Workspace
from sanjayawatch.repositories import workspaces as repo
from sanjayawatch.repositories.common import commit, get_by_public_id, not_found
from sanjayawatch.schemas.workspaces import (
    EnvironmentCreate,
    EnvironmentUpdate,
    WorkspaceCreate,
    WorkspaceUpdate,
)
from sanjayawatch.services import audit


def slugify(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "untitled"


async def list_workspaces(session: AsyncSession) -> list[Workspace]:
    return await repo.list_workspaces(session)


async def get_workspace(session: AsyncSession, workspace_id: UUID) -> Workspace:
    workspace = await get_by_public_id(session, Workspace, workspace_id)
    if workspace is None:
        raise not_found("workspaces", "Workspace")
    return workspace


async def create_workspace(session: AsyncSession, data: WorkspaceCreate) -> Workspace:
    workspace = Workspace(name=data.name, slug=data.slug or slugify(data.name))
    session.add(workspace)
    audit.record(session, action="workspace.created", target=workspace, workspace_id=None)
    await commit(session)
    return workspace


async def update_workspace(
    session: AsyncSession, workspace: Workspace, data: WorkspaceUpdate
) -> Workspace:
    if data.name is not None:
        workspace.name = data.name
    if "theme_color" in data.model_fields_set:
        workspace.theme_color = data.theme_color
    if data.display_settings is not None:
        workspace.display_settings = data.display_settings.to_json()
    session.add(workspace)
    audit.record(session, action="workspace.updated", target=workspace, workspace_id=workspace.pk)
    await commit(session)
    return workspace


async def delete_workspace(session: AsyncSession, workspace: Workspace) -> None:
    audit.record(
        session,
        action="workspace.deleted",
        target=workspace,
        workspace_id=None,
        detail={"name": workspace.name},
    )
    await session.delete(workspace)
    await commit(session)


async def list_environments(session: AsyncSession, workspace: Workspace) -> list[Environment]:
    return await repo.list_environments(session, workspace.pk)


async def get_environment(
    session: AsyncSession, workspace: Workspace, environment_id: UUID
) -> Environment:
    environment = await get_by_public_id(session, Environment, environment_id)
    if environment is None or environment.workspace_id != workspace.pk:
        raise not_found("workspaces", "Environment")
    return environment


async def create_environment(
    session: AsyncSession, workspace: Workspace, data: EnvironmentCreate
) -> Environment:
    existing = await repo.count_environments(session, workspace.pk)
    is_default = data.is_default or existing == 0
    if is_default:
        await repo.clear_default_environment(session, workspace.pk)
    environment = Environment(
        workspace_id=workspace.pk,
        name=data.name,
        slug=data.slug or slugify(data.name),
        position=existing,
        is_protected=data.is_protected,
        is_default=is_default,
    )
    if data.color is not None:
        environment.color = data.color
    session.add(environment)
    audit.record(
        session, action="environment.created", target=environment, workspace_id=workspace.pk
    )
    await commit(session)
    return environment


async def update_environment(
    session: AsyncSession, workspace: Workspace, environment: Environment, data: EnvironmentUpdate
) -> Environment:
    if data.is_default:
        await repo.clear_default_environment(session, workspace.pk)
        environment.is_default = True
    if data.name is not None:
        environment.name = data.name
    if data.color is not None:
        environment.color = data.color
    if data.position is not None:
        environment.position = data.position
    if data.is_protected is not None:
        environment.is_protected = data.is_protected
    if data.display_settings is not None:
        environment.display_settings = data.display_settings.to_json()
    session.add(environment)
    audit.record(
        session, action="environment.updated", target=environment, workspace_id=workspace.pk
    )
    await commit(session)
    return environment


async def delete_environment(
    session: AsyncSession, workspace: Workspace, environment: Environment
) -> None:
    audit.record(
        session,
        action="environment.deleted",
        target=environment,
        workspace_id=workspace.pk,
        detail={"name": environment.name},
    )
    await session.delete(environment)
    await commit(session)
