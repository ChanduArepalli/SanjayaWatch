# SanjayaWatch

Open-source, self-hosted monitoring for the systems you already run: databases, Nginx logs, Prometheus
metrics, uptime and security signals — in one workspace, with an environment switcher (prod / staging /
anything you add) and Metabase-style dashboards.

> **Status: early, usable for live SQL dashboards.** Connect PostgreSQL databases per environment,
> write SQL, see it as a chart or table, give it a refresh timer, and put it on a dashboard that
> updates itself. Logs, Prometheus, alerting and the rest are specified in `docs/` but not built.
> **There is no login yet** — run it on localhost or behind a VPN / authenticated reverse proxy only.

## What it does (planned for the first version)

| Feature | Module doc |
|---|---|
| Workspaces with switchable environments | [workspaces](docs/modules/workspaces/README.md) |
| Database, SSH and Prometheus connections per environment (several databases, one primary) | [connections](docs/modules/connections/README.md) |
| Nginx logs over SSH — parsed views and live tail | [log-streams](docs/modules/log-streams/README.md) |
| Prometheus metrics and PromQL explorer | [metrics](docs/modules/metrics/README.md) |
| Security signals and investigation flow | [security-monitoring](docs/modules/security-monitoring/README.md) |
| Dashboards with charts, pages, export / import | [dashboards](docs/modules/dashboards/README.md) |
| Alerting to Slack, email and webhooks | [alerting](docs/modules/alerting/README.md) |
| Uptime checks (HTTP, TCP, TLS expiry) | [uptime-checks](docs/modules/uptime-checks/README.md) |
| AI assist (natural language to SQL / PromQL) | [ai-assist](docs/modules/ai-assist/README.md) |

Start with the [product overview](docs/overview/product.md) and the [architecture](docs/overview/architecture.md).

## Stack

FastAPI (Python 3.14) · Next.js 16 + TypeScript · PostgreSQL 18 · Redis 7 · Docker Compose.
Decisions and pinned versions: [ADR-0001](docs/adr/0001-stack-and-pinned-versions.md).

## Run it

Requires Docker and [Bun](https://bun.sh).

```bash
cp .env.example .env        # fill in the two passwords and the secrets master key
bun run docker:up           # builds, migrates the database, starts db, redis and api
open http://127.0.0.1:5300              # the app
open http://127.0.0.1:5800/api/docs     # the API
```

Details and troubleshooting: [docs/runbooks/docker.md](docs/runbooks/docker.md).

## Develop

```bash
cd apps/api
uv sync
export TEST_DATABASE_URL=postgresql+asyncpg://user:password@127.0.0.1:5432/sanjayawatch_test
uv run ruff check . && uv run ruff format --check . && uv run mypy && uv run pytest
```

## Repository layout

```
apps/api/     FastAPI service
apps/web/     Next.js app — explorer, dashboards, connections
infra/        Docker Compose
docs/         product overview, module specs, ADRs, runbooks, standards
```

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

## Licence

[Apache-2.0](LICENSE)
