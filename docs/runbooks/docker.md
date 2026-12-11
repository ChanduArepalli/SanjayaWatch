# Runbook: run SanjayaWatch in Docker

| | |
|---|---|
| **Severity** | — (operating procedure) |
| **Owner** | @chanduarepalli |
| **Last tested** | not yet — the stack has not been started since it was written (2026-12-10) |

Everything runs in containers (standards 6.14). Nothing is installed on the host except Docker (and Bun
for the helper scripts).

## Services

| Service | Image | Host port (bound to 127.0.0.1) | Notes |
|---|---|---|---|
| api | built from `apps/api/Dockerfile` (python:3.14-slim) | 5800 → 8000 (`API_PORT`) | read-only filesystem, non-root, no capabilities |
| db | `postgres:18` | none | internal network only; data in the `db-data` volume |
| redis | `redis:7` | none | internal network only; password required; data in `redis-data` |
| migrate | same image as api | none | one-shot: `alembic upgrade head`, must exit 0 before api starts |
| web | built from `apps/web/Dockerfile` (oven/bun:1.4.4, Next.js standalone) | 5300 → 3000 (`WEB_PORT`) | read-only filesystem, non-root; reaches the API at `http://api:8000` |

Host ports are set in `.env`: `API_PORT` (default 5800) and `WEB_PORT` (default 5300). Inside the stack the API listens on 8000 and the web app on 3000; only the host side changes.

## First start

1. `cp .env.example .env`. Set `POSTGRES_PASSWORD` and `REDIS_PASSWORD` to long random values (letters and digits), and `SANJAYAWATCH_SECRETS_MASTER_KEY` to the output of `openssl rand -base64 32`. Never commit `.env`. **Back up the master key** — without it, saved connection passwords cannot be read.
2. `bun run docker:up` (same as `docker compose --env-file .env -f infra/compose.yaml up -d --build`)
3. `bun run docker:ps` — `db`, `redis` and `api` show `healthy`; `migrate` has exited with code 0.
4. Open http://127.0.0.1:5300 — the first screen creates a workspace. `curl http://127.0.0.1:5800/readyz` returns `{"status":"ok",…}`. API docs: http://127.0.0.1:8000/api/docs

There is no login yet. Keep the port on localhost, or reach it through a VPN or an authenticating
reverse proxy.

## Everyday commands

| Task | Command |
|---|---|
| Rebuild after code changes | `bun run docker:up` |
| Apply new migrations without restarting everything | `bun run docker:migrate` |
| Logs | `bun run docker:logs` |
| Status | `bun run docker:ps` |
| Stop, keep data | `bun run docker:down` |
| Local development with database and Redis ports for desktop tools | `bun run docker:dev` |

## Symptoms and fixes

| Symptom | Cause | Fix |
|---|---|---|
| `set POSTGRES_PASSWORD in .env` on start | `.env` missing or empty value | Fill `.env`, start again |
| `db` unhealthy after changing the password | The volume was initialised with the old password | Change the role's password inside the database to match `.env`; do not delete the volume unless the data is disposable |
| `api` restarts with a read-only filesystem error | Code tried to write outside `/tmp` | Write to `/tmp` or add a named volume for that path |
| A connection test fails for a database on this machine | `localhost` inside the container is the container itself | Use `host.docker.internal` as the host |
| "The stored password cannot be decrypted" | `SANJAYAWATCH_SECRETS_MASTER_KEY` changed | Restore the old key, or enter each connection password again |
| Port 5800 or 5300 already in use | Another process on the host | Set `API_PORT` or `WEB_PORT` in `.env` |

## Known gaps

- The API connects to its own database as the role that owns the tables. Standards 6.14 asks for a separate, non-owner application role; not done yet.
- Redis is started but not used yet (it is for result caching, jobs and live updates).
- This stack has been written but never started with Docker; the API and the web app are tested outside Docker (unit tests plus a browser run of the full flow).
