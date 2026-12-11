"""Test setup: a real PostgreSQL, migrated once, and one rolled-back transaction per test."""

import base64
import os
import secrets
import subprocess
import sys
from collections.abc import AsyncIterator
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.engine import URL, make_url
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool
from sqlmodel.ext.asyncio.session import AsyncSession

TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL", "")
if not TEST_DATABASE_URL:
    raise pytest.UsageError(
        "Set TEST_DATABASE_URL to a disposable PostgreSQL database, "
        "e.g. postgresql+asyncpg://user:password@127.0.0.1:5432/sanjayawatch_test"
    )

os.environ["SANJAYAWATCH_ENVIRONMENT"] = "test"
os.environ["SANJAYAWATCH_DATABASE_URL"] = TEST_DATABASE_URL
os.environ["SANJAYAWATCH_SECRETS_MASTER_KEY"] = base64.b64encode(secrets.token_bytes(32)).decode()
os.environ["SANJAYAWATCH_QUERY_TIMEOUT_SECONDS"] = "1"
os.environ["SANJAYAWATCH_QUERY_MAX_ROWS"] = "50"

from sanjayawatch.core.db import get_session  # noqa: E402
from sanjayawatch.main import create_app  # noqa: E402

API_ROOT = Path(__file__).resolve().parent.parent


@pytest.fixture(scope="session")
def migrated() -> None:
    subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], cwd=API_ROOT, check=True)


@pytest.fixture
async def session(migrated: None) -> AsyncIterator[AsyncSession]:
    engine = create_async_engine(TEST_DATABASE_URL, poolclass=NullPool)
    async with engine.connect() as connection:
        transaction = await connection.begin()
        db_session = AsyncSession(
            bind=connection, expire_on_commit=False, join_transaction_mode="create_savepoint"
        )
        yield db_session
        await db_session.close()
        await transaction.rollback()
    await engine.dispose()


@pytest.fixture
async def client(session: AsyncSession) -> AsyncIterator[AsyncClient]:
    app = create_app()

    async def _session() -> AsyncIterator[AsyncSession]:
        yield session

    app.dependency_overrides[get_session] = _session
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as http:
        yield http


@pytest.fixture(scope="session")
def target() -> URL:
    """The monitored database used in tests: the test server itself."""
    return make_url(TEST_DATABASE_URL)


class Api:
    """Small helpers so tests read as a story."""

    def __init__(self, http: AsyncClient, target: URL) -> None:
        self.http = http
        self.target = target

    async def workspace(self, name: str = "Shop") -> str:
        response = await self.http.post("/api/v1/workspaces", json={"name": name})
        assert response.status_code == 201, response.text
        return str(response.json()["id"])

    async def environment(self, workspace: str, name: str) -> str:
        response = await self.http.post(
            f"/api/v1/workspaces/{workspace}/environments", json={"name": name}
        )
        assert response.status_code == 201, response.text
        return str(response.json()["id"])

    async def source(self, workspace: str, name: str = "main-db") -> str:
        response = await self.http.post(
            f"/api/v1/workspaces/{workspace}/sources", json={"name": name}
        )
        assert response.status_code == 201, response.text
        return str(response.json()["id"])

    def connection_body(
        self, *, password: str | None = None, database: str | None = None
    ) -> dict[str, str | int | None]:
        return {
            "host": self.target.host,
            "port": self.target.port,
            "database": database or self.target.database,
            "username": self.target.username,
            "password": self.target.password if password is None else password,
            "ssl_mode": "disable",
        }

    async def connect(
        self,
        workspace: str,
        environment: str,
        source: str,
        *,
        password: str | None = None,
        database: str | None = None,
    ) -> dict[str, str | int | bool | None]:
        response = await self.http.put(
            f"/api/v1/workspaces/{workspace}/environments/{environment}/connections/{source}",
            json=self.connection_body(password=password, database=database),
        )
        assert response.status_code == 200, response.text
        body: dict[str, str | int | bool | None] = response.json()
        return body

    async def connected_workspace(self) -> tuple[str, str, str]:
        """A workspace with a `prod` environment whose `main-db` is connected."""
        workspace = await self.workspace()
        environment = await self.environment(workspace, "Prod")
        source = await self.source(workspace)
        await self.connect(workspace, environment, source)
        return workspace, environment, source


@pytest.fixture
def api(client: AsyncClient, target: URL) -> Api:
    return Api(client, target)
