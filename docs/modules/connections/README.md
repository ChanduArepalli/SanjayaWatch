# Connections module

| | |
|---|---|
| **Status** | in development — API and web UI built |
| **Owner** | @chanduarepalli |
| **Last reviewed** | 2026-12-10 |
| **Current version** | see [CHANGELOG](./CHANGELOG.md) |
| **Depends on** | workspaces, admin-audit |
| **Used by** | dashboards, log-streams, metrics, alerting, ai-assist |

## 1. Summary

Defines the named sources of a workspace and, for each environment, the real connection behind each name: databases (several per environment, one primary), SSH hosts and Prometheus servers. Owns secret storage and the single query runner.

**Built so far (2026-12-10).** The API is built and tested for PostgreSQL databases. Not built yet: SSH hosts, Prometheus, SSH tunnels, the periodic health job, result caching and secret rotation windows. The password is stored encrypted on the `connections` row (`password_ciphertext`) rather than in a separate `connection_secrets` table.

## 2. Scope

**In scope**
- Sources: workspace-level names with a kind (`database`, `ssh_host`, `prometheus`)
- Connections: one per source per environment — host, port, database, user, TLS options, optional SSH tunnel / bastion
- Several database sources per environment; exactly one `is_primary` per environment
- Database engines: PostgreSQL first, then MySQL / MariaDB
- Prometheus auth: none, basic, bearer token, mutual TLS; works with Prometheus-compatible APIs (VictoriaMetrics, Thanos, Mimir)
- SSH: key authentication only, pinned host key (shown for confirmation on first connect), optional bastion
- Test connection button and a periodic health check with last status and latency
- Query runner: read-only session, statement timeout, row cap, bound parameters, result cache, `query_runs` audit row
- Schema browser for databases (tables, columns, types) — metadata only

**Out of scope** (and where it lives instead)
- Charts and saved questions → dashboards
- Log parsing → log-streams
- Writing to monitored systems → never

## 3. Roles & permissions

Authentication is deferred ([ADR-0003](../../adr/0003-defer-authentication.md)): today every action is available to the local operator, resolved through the `get_actor` dependency. Planned once roles exist: admin and editor can change, viewer can read, and protected environments need an explicit grant.

## 4. Key flows

- Add source `main-db` (database) → fill the connection for the current environment → Test → Save. Other environments show the source as "not connected" until filled.
- Set primary → the previous primary of that environment is unset in the same transaction.
- Rotate a secret → new value is write-only; the old ciphertext is kept for one rotation window, then purged.

## 5. Code locations

| Layer | Path |
|---|---|
| Table models | `apps/api/src/sanjayawatch/models/connections.py` |
| Schemas | `apps/api/src/sanjayawatch/schemas/connections.py` |
| Router | `apps/api/src/sanjayawatch/routers/connections.py` |
| Service | `apps/api/src/sanjayawatch/services/connections.py` |
| Repository | `apps/api/src/sanjayawatch/repositories/connections.py` |
| Jobs | `apps/api/src/sanjayawatch/workers/connections.py` |
| Web pages | `apps/web/app/(app)/w/[workspace]/e/[environment]/connections/` |
| Web components | `apps/web/components/connections/` |
| Tests | `apps/api/tests/connections/`, `apps/web/e2e/connections.spec.ts` |

## 6. Data model

Every table also has `id` (bigint), `public_id` (UUIDv7), `created_at` and `updated_at`.

| Table | Purpose | Key columns | Personal or sensitive data? |
|---|---|---|---|
| `sources` | Named slot at workspace level | `workspace_id`, `name` (unique per workspace), `kind`, `engine` | no |
| `connections` | Real endpoint for a source in one environment | `source_id`, `environment_id` (unique together), `host`, `port`, `database`, `username`, `options` jsonb, `is_primary`, `status`, `last_checked_at` | hostnames, usernames |
| `connection_secrets` | Encrypted credentials | `connection_id`, `kind`, `ciphertext`, `key_version`, `rotated_at` | secrets |
| `query_runs` | Audit of every query | `workspace_id`, `environment_id`, `source_id`, `origin` (explorer / card / alert / ai), `query_hash`, `duration_ms`, `row_count`, `status` | no (query text stored only if enabled) |

## 7. API

| Method | Path | Purpose |
|---|---|---|
| GET / POST | `/api/v1/workspaces/{workspace}/sources` | list / create sources |
| PATCH / DELETE | `/api/v1/workspaces/{workspace}/sources/{source}` | update / remove |
| GET / PUT / DELETE | `/api/v1/workspaces/{workspace}/environments/{environment}/connections/{source}` | read (no secrets) / upsert / remove |
| POST | `/api/v1/workspaces/{workspace}/environments/{environment}/connections/{source}/test` | test with saved or supplied values |
| POST | `/api/v1/workspaces/{workspace}/environments/{environment}/connections/{source}/primary` | set as primary database |
| GET | `/api/v1/workspaces/{workspace}/environments/{environment}/connections/{source}/schema` | tables and columns |
| POST | `/api/v1/workspaces/{workspace}/environments/{environment}/queries` | run a query through the query runner |

Errors use RFC 9457 Problem Details with codes prefixed `connections.` (for example `connections.not_found`).

## 8. Background jobs, events & realtime

| Name | Trigger | What it does | Retries |
|---|---|---|---|
| `connection_health` | every 60 s | Checks each enabled connection; updates status | no retry; next tick |

## 9. Configuration

Names only. Never put values here.

| Env var | Purpose |
|---|---|
| `SANJAYAWATCH_SECRETS_MASTER_KEY` | Wraps the data keys that encrypt connection secrets |
| `SANJAYAWATCH_QUERY_TIMEOUT_SECONDS` | Default statement timeout |
| `SANJAYAWATCH_QUERY_MAX_ROWS` | Default row cap |

## 10. Security & privacy

- Envelope encryption (AES-256-GCM); secrets never returned, logged or exported (ADR-0002).
- Read-only is enforced twice: a PostgreSQL read-only transaction, and a statement guard (`services/read_only.py`) that rejects any non-read statement before a connection is opened. Rejected writes are audited (`connections.write_rejected`).
- Recommend a dedicated read-only role on each monitored database; the UI shows a ready-made `CREATE ROLE` snippet. The session is also set read-only as a second guard.
- TLS required by default for databases and Prometheus; disabling it needs an explicit choice and is flagged in the UI.
- Outbound-address guard blocks link-local and cloud-metadata addresses.
- Stricter limits and a confirmation step for ad-hoc queries on protected environments.
- Audit events: source / connection create, update, delete, secret rotation, primary change, test.

## 11. Observability

To be defined when the module is built: key metrics, log events and alert → runbook links.

## 12. Testing

To be written with the module. How to run: `uv run pytest tests/connections` · `bunx playwright test e2e/connections.spec.ts`

## 13. Known limitations & tech debt

- SSH client library needs a licence decision (see PROJECT-RULES).
- Losing the master key makes stored secrets unrecoverable.

## 14. Roadmap

- MySQL / MariaDB, then MSSQL, ClickHouse, MongoDB
- Vault and cloud KMS backends
- Connection pooling limits per source
- Column masking rules

## 15. Related

- [Product overview](../../overview/product.md) · [Architecture](../../overview/architecture.md)
- ADRs: [0002](../../adr/0002-core-architecture-decisions.md), [0003](../../adr/0003-defer-authentication.md)
- Change records: [changes/](./changes/)
