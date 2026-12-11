"""Snippet queries."""

from sqlmodel import col, select
from sqlmodel.ext.asyncio.session import AsyncSession

from sanjayawatch.models import Snippet


async def list_snippets(session: AsyncSession, workspace_id: int) -> list[Snippet]:
    result = await session.exec(
        select(Snippet).where(Snippet.workspace_id == workspace_id).order_by(col(Snippet.name))
    )
    return list(result.all())


async def bodies_by_name(session: AsyncSession, workspace_id: int) -> dict[str, str]:
    """Every snippet's content keyed by name, for expanding {{snippet: name}} at run time."""
    return {s.name: s.content for s in await list_snippets(session, workspace_id)}


async def get_by_name(session: AsyncSession, workspace_id: int, name: str) -> Snippet | None:
    result = await session.exec(
        select(Snippet).where(Snippet.workspace_id == workspace_id, Snippet.name == name)
    )
    return result.first()
