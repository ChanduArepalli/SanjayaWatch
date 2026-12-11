"""Source and connection queries."""

from sqlalchemy import update
from sqlmodel import col, select
from sqlmodel.ext.asyncio.session import AsyncSession

from sanjayawatch.models import Connection, Source


async def list_sources(session: AsyncSession, workspace_id: int) -> list[Source]:
    result = await session.exec(
        select(Source).where(Source.workspace_id == workspace_id).order_by(col(Source.name))
    )
    return list(result.all())


async def get_source(session: AsyncSession, source_id: int) -> Source | None:
    return await session.get(Source, source_id)


async def get_connection(
    session: AsyncSession, environment_id: int, source_id: int
) -> Connection | None:
    result = await session.exec(
        select(Connection).where(
            Connection.environment_id == environment_id, Connection.source_id == source_id
        )
    )
    return result.first()


async def list_connections(session: AsyncSession, environment_id: int) -> list[Connection]:
    result = await session.exec(
        select(Connection).where(Connection.environment_id == environment_id)
    )
    return list(result.all())


async def get_primary(session: AsyncSession, environment_id: int) -> Connection | None:
    result = await session.exec(
        select(Connection).where(
            Connection.environment_id == environment_id, col(Connection.is_primary).is_(True)
        )
    )
    return result.first()


async def clear_primary(session: AsyncSession, environment_id: int) -> None:
    await session.exec(
        update(Connection)
        .where(col(Connection.environment_id) == environment_id)
        .values(is_primary=False)
    )
