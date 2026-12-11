"""Log-source and dataset queries."""

from sqlmodel import col, desc, select
from sqlmodel.ext.asyncio.session import AsyncSession

from sanjayawatch.models import LogDataset, LogSource


async def list_sources(session: AsyncSession, workspace_id: int) -> list[LogSource]:
    result = await session.exec(
        select(LogSource)
        .where(LogSource.workspace_id == workspace_id)
        .order_by(col(LogSource.name))
    )
    return list(result.all())


async def list_datasets(session: AsyncSession, log_source_id: int) -> list[LogDataset]:
    result = await session.exec(
        select(LogDataset)
        .where(LogDataset.log_source_id == log_source_id)
        .order_by(desc(col(LogDataset.created_at)))
    )
    return list(result.all())
