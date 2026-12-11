"""Lookups and write helpers shared by every repository."""

from http import HTTPStatus
from uuid import UUID

from sqlalchemy.exc import IntegrityError
from sqlmodel import col, select
from sqlmodel.ext.asyncio.session import AsyncSession

from sanjayawatch.core.errors import AppError
from sanjayawatch.models.base import BaseTable


def not_found(module: str, what: str) -> AppError:
    return AppError(
        status=HTTPStatus.NOT_FOUND, code=f"{module}.not_found", title=f"{what} not found"
    )


async def get_by_public_id[T: BaseTable](
    session: AsyncSession, model: type[T], public_id: UUID
) -> T | None:
    result = await session.exec(select(model).where(col(model.public_id) == public_id))
    return result.first()


def _conflict(exc: IntegrityError) -> AppError:
    error = AppError(
        status=HTTPStatus.CONFLICT,
        code="request.conflict",
        title="Conflicts with existing data",
        detail="The name is already taken, or the record is still used elsewhere.",
    )
    error.__cause__ = exc
    return error


async def flush(session: AsyncSession) -> None:
    try:
        await session.flush()
    except IntegrityError as exc:
        await session.rollback()
        raise _conflict(exc) from exc


async def commit(session: AsyncSession) -> None:
    try:
        await session.commit()
    except IntegrityError as exc:
        await session.rollback()
        raise _conflict(exc) from exc
