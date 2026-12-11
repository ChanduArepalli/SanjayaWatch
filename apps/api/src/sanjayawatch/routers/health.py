"""Liveness and readiness probes."""

from datetime import datetime
from http import HTTPStatus
from importlib.metadata import version
from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel
from sqlalchemy.exc import SQLAlchemyError
from sqlmodel import select

from sanjayawatch.core.dates import utc_now
from sanjayawatch.core.db import SessionDep
from sanjayawatch.core.errors import AppError, ProblemDetail

router = APIRouter(tags=["health"])


class HealthRead(BaseModel):
    status: Literal["ok"]
    version: str
    time: datetime


def _ok() -> HealthRead:
    return HealthRead(status="ok", version=version("sanjayawatch"), time=utc_now())


@router.get("/healthz", response_model=HealthRead, summary="Liveness probe")
async def healthz() -> HealthRead:
    return _ok()


@router.get(
    "/readyz",
    response_model=HealthRead,
    summary="Readiness probe — the database answers",
    responses={503: {"model": ProblemDetail}},
)
async def readyz(session: SessionDep) -> HealthRead:
    try:
        await session.exec(select(1))
    except (SQLAlchemyError, OSError) as exc:
        raise AppError(
            status=HTTPStatus.SERVICE_UNAVAILABLE,
            code="server.database_unavailable",
            title="The database is not reachable",
        ) from exc
    return _ok()
