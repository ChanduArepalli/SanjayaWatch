"""Async engine and session for SanjayaWatch's own database."""

from collections.abc import AsyncIterator
from functools import lru_cache
from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine
from sqlmodel.ext.asyncio.session import AsyncSession

from sanjayawatch.core.settings import get_settings


@lru_cache
def get_engine() -> AsyncEngine:
    url = get_settings().database_url
    if url is None:
        raise RuntimeError("SANJAYAWATCH_DATABASE_URL is not set")
    return create_async_engine(url.get_secret_value(), pool_pre_ping=True)


async def get_session() -> AsyncIterator[AsyncSession]:
    async with AsyncSession(get_engine(), expire_on_commit=False) as session:
        yield session


SessionDep = Annotated[AsyncSession, Depends(get_session)]
