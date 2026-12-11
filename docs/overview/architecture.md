# SanjayaWatch architecture

**Last reviewed:** 2026-12-10

## System context

```mermaid
flowchart LR
  user[Operator] --> web[apps/web · Next.js]
  web --> api[apps/api · FastAPI]
  web <-. live tail, live cards .-> rt[Socket.IO on the API]
  api --> pg[(PostgreSQL · app data)]
  api --> redis[(Redis · cache, queues, streams)]
  redis --> worker[ARQ workers]
  worker --> pg
  subgraph monitored[Monitored systems — read-only]
    tdb[(Databases)]
    ssh[Servers over SSH · Nginx logs]
    prom[Prometheus]
    http[HTTP / TCP endpoints]
  end
  api --> tdb
  api --> prom
  worker --> tdb
  worker --> ssh
  worker --> prom
  worker --> http
  worker --> notify[Slack · email · webhooks]
  api -. optional .-> llm[LLM provider]
```

## Containers & responsibilities

| Container | Responsibility | Scales by |
|---|---|---|
| web | UI, server-side data fetching | replicas |
| api | REST API, query execution, realtime gateway | replicas |
| worker | Log tailing and ingestion, alert evaluation, uptime probes, notifications, retention | replicas per queue |
| db | SanjayaWatch's own data (PostgreSQL 18) | single node; backups |
| redis | Query cache, job queues, live-tail streams, Socket.IO manager | single node |

Monitored systems are never part of the stack. SanjayaWatch connects out to them.

## Source resolution (the central mechanism)

```mermaid
flowchart LR
  card[Card / alert / log view] -->|source name: main-db| resolver[Source resolver]
  env[Selected environment] --> resolver
  resolver -->|connection for this environment| runner[Query runner]
  runner -->|read-only, timeout, row cap| target[(Monitored system)]
  runner --> audit[Query audit]
  runner --> cache[(Redis cache)]
```

Every query — from a dashboard, the explorer, an alert rule or AI assist — goes through the same
runner, so the read-only guard, limits, audit and caching cannot be bypassed.

## Cross-cutting concerns

- **Auth:** deferred ([ADR-0003](../adr/0003-defer-authentication.md)). Ports are bound to localhost.
- **Secrets:** envelope encryption, write-only ([ADR-0002](../adr/0002-core-architecture-decisions.md)).
- **Audit:** append-only log of configuration changes, query runs, exports and imports.
- **Observability:** structlog JSON with `request_id`; `/healthz`; `/readyz` (database check). OpenTelemetry is not wired yet.
- **Errors:** RFC 9457 Problem Details with a machine-readable `code`.
- **Data residency:** all data stays on the operator's infrastructure. AI assist is the only feature that can send data out, and it is off by default.

## Module map

| Module | Owns tables | Talks to |
|---|---|---|
| workspaces | `workspaces`, `environments` | — |
| connections | `sources`, `connections`, `connection_secrets` | workspaces |
| log-streams | `log_sources`, `log_formats`, `log_entries` (partitioned) | connections (SSH) |
| metrics | `saved_metric_queries` | connections (Prometheus) |
| dashboards | `collections`, `dashboards`, `dashboard_pages`, `cards`, `questions`, `dashboard_versions` | connections, log-streams, metrics, uptime-checks |
| alerting | `alert_rules`, `alert_events`, `silences`, `notification_channels` | dashboards (questions), notifications |
| uptime-checks | `uptime_checks`, `uptime_results` (partitioned) | workspaces |
| security-monitoring | `detection_rules`, `security_events` | log-streams, metrics, admin-audit, alerting |
| ai-assist | `ai_requests` | connections (schema metadata), dashboards |
| admin-audit | `audit_events`, `query_runs` | all |
| notifications | `notification_deliveries` | alerting |
| settings | `instance_settings`, `feature_flags` | all |
| auth, users-roles | deferred | — |
