# SanjayaWatch API

FastAPI service. Rules: `docs/standards/04-backend-api.md`. Endpoints: `/api/docs` when running.

## Checks

Tests need a disposable PostgreSQL database (they run against the real thing, never SQLite):

```bash
uv sync
export TEST_DATABASE_URL=postgresql+asyncpg://user:password@127.0.0.1:5432/sanjayawatch_test
uv run ruff check . && uv run ruff format --check . && uv run mypy && uv run pytest
```

`bun run docker:dev` from the repo root publishes the stack's PostgreSQL on 127.0.0.1:5432; create a
`sanjayawatch_test` database there for the tests.

## Migrations

```bash
export SANJAYAWATCH_DATABASE_URL=postgresql+asyncpg://user:password@127.0.0.1:5432/sanjayawatch
uv run alembic revision --autogenerate -m "describe the change"   # then review the file
uv run alembic upgrade head && uv run alembic downgrade -1 && uv run alembic upgrade head
```

Every migration has a working `downgrade()`. In Docker, the `migrate` service runs `upgrade head`
before the API starts.
