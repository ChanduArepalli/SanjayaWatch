# Deployment

**Last reviewed:** 2026-12-11 · Self-hosted, Docker only, one organisation per install.

## Pre-deployment verification (2026-12-11)

| Check | Result |
|---|---|
| API lint (ruff) | pass |
| API types (mypy strict) | pass — 59 files |
| API tests (pytest) | 137 passed, 1 skipped; 1 known Redis test-teardown flake (passes in isolation) |
| Migrations from scratch (0001→0005) | pass — 14 tables incl. `log_sources`, `log_datasets` |
| Web types (tsc) | pass |
| Web lint (eslint) | pass |
| Web tests (bun) | 68 passed |
| Web production build (next) | pass — 14 routes |
| `docker compose config` | valid (with `.env`) |
| Dockerfiles (api, web) | present; non-root users; migrate copies migrations with correct ownership |

## Prerequisites

- Docker and the Compose plugin on the host.
- A reverse proxy (nginx/Caddy/Traefik) terminating TLS in front of the published ports — the app
  publishes only to `127.0.0.1`.

## Steps

```bash
# 1. Configure secrets
cp infra/.env.example infra/.env
#   fill in POSTGRES_PASSWORD, REDIS_PASSWORD, SANJAYAWATCH_SECRETS_MASTER_KEY
#   (see the comments in .env.example for how to generate each)

# 2. Build and start (from infra/)
cd infra
docker compose --env-file .env up -d --build
```

Compose starts, in order: `db` (Postgres) and `redis` → `migrate` (runs `alembic upgrade head`,
exits) → `api` and `web`. The `api` and `web` ports bind to `127.0.0.1:5800` and `127.0.0.1:5300`
by default (override with `API_PORT` / `WEB_PORT`).

## Post-deploy checks

```bash
docker compose ps                        # api, web, db, redis up; migrate exited 0
curl -fsS http://127.0.0.1:5800/healthz  # API liveness
curl -fsS http://127.0.0.1:5800/readyz   # API readiness (checks the database)
curl -fsS http://127.0.0.1:5300/         # web responds
```

Then open the web URL behind your proxy, create a workspace and environment, add a database
connection, and run a query.

## Persistent data & the media volume

- Postgres and Redis use named Docker volumes.
- Uploaded logs and parsed Parquet live in the **`./media`** bind mount (host `./media` →
  container `/app/media`). It is writable on an otherwise read-only container. Back it up alongside
  the database, or treat it as reproducible if you keep the raw log files elsewhere.

## Backups

- **Database:** `docker compose exec db pg_dump -U sanjayawatch_owner sanjayawatch > backup.sql`.
- **Master key:** back up `SANJAYAWATCH_SECRETS_MASTER_KEY` securely and separately. If it is lost,
  stored connection secrets (DB/SSH credentials) cannot be decrypted.
- **Media:** back up `./media` if uploaded datasets must survive.

## Upgrades

```bash
cd infra
git pull
docker compose --env-file .env up -d --build   # migrate runs any new migrations first
```

Migrations are forward-only and run automatically by the `migrate` service before `api` starts.

## Notes

- Authentication is deferred — keep the instance behind a VPN or trusted network until auth ships.
- No telemetry is sent.
