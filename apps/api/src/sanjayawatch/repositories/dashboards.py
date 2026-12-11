"""Question, dashboard, page and card queries."""

from uuid import UUID

from sqlalchemy import func
from sqlmodel import col, select
from sqlmodel.ext.asyncio.session import AsyncSession

from sanjayawatch.models import Card, Dashboard, DashboardPage, Question, Source


async def list_questions(
    session: AsyncSession, workspace_id: int
) -> list[tuple[Question, UUID | None]]:
    """Questions with the public id of their source (None = environment primary)."""
    result = await session.exec(
        select(Question, col(Source.public_id))
        .outerjoin(Source, col(Question.source_id) == col(Source.id))
        .where(Question.workspace_id == workspace_id)
        .order_by(col(Question.name))
    )
    return [(question, source_public_id) for question, source_public_id in result.all()]


async def list_dashboards(session: AsyncSession, workspace_id: int) -> list[Dashboard]:
    result = await session.exec(
        select(Dashboard)
        .where(Dashboard.workspace_id == workspace_id)
        .order_by(col(Dashboard.name))
    )
    return list(result.all())


async def list_pages(session: AsyncSession, dashboard_id: int) -> list[DashboardPage]:
    result = await session.exec(
        select(DashboardPage)
        .where(DashboardPage.dashboard_id == dashboard_id)
        .order_by(col(DashboardPage.position), col(DashboardPage.id))
    )
    return list(result.all())


async def count_pages(session: AsyncSession, dashboard_id: int) -> int:
    result = await session.exec(
        select(func.count())
        .select_from(DashboardPage)
        .where(DashboardPage.dashboard_id == dashboard_id)
    )
    return result.one()


async def list_cards(session: AsyncSession, page_ids: list[int]) -> list[tuple[Card, UUID | None]]:
    """Cards of the given pages with the public id of their question (None = text card)."""
    if not page_ids:
        return []
    result = await session.exec(
        select(Card, col(Question.public_id))
        .outerjoin(Question, col(Card.question_id) == col(Question.id))
        .where(col(Card.page_id).in_(page_ids))
        .order_by(col(Card.id))
    )
    return [(card, question_public_id) for card, question_public_id in result.all()]
