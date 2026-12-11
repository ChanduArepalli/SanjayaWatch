"""Workspace and environment queries."""

from sqlalchemy import func, update
from sqlmodel import col, select
from sqlmodel.ext.asyncio.session import AsyncSession

from sanjayawatch.models import Environment, Workspace


async def list_workspaces(session: AsyncSession) -> list[Workspace]:
    result = await session.exec(select(Workspace).order_by(col(Workspace.name)))
    return list(result.all())


async def list_environments(session: AsyncSession, workspace_id: int) -> list[Environment]:
    result = await session.exec(
        select(Environment)
        .where(Environment.workspace_id == workspace_id)
        .order_by(col(Environment.position), col(Environment.id))
    )
    return list(result.all())


async def count_environments(session: AsyncSession, workspace_id: int) -> int:
    result = await session.exec(
        select(func.count())
        .select_from(Environment)
        .where(Environment.workspace_id == workspace_id)
    )
    return result.one()


async def clear_default_environment(session: AsyncSession, workspace_id: int) -> None:
    await session.exec(
        update(Environment)
        .where(col(Environment.workspace_id) == workspace_id)
        .values(is_default=False)
    )
