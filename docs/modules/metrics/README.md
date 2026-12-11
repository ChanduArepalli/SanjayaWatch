# Metrics module

| | |
|---|---|
| **Status** | planned |
| **Owner** | @chanduarepalli |
| **Last reviewed** | 2026-12-10 |
| **Current version** | see [CHANGELOG](./CHANGELOG.md) |
| **Depends on** | connections (Prometheus) |
| **Used by** | dashboards, alerting, security-monitoring |

## 1. Summary

Uses existing Prometheus servers as data sources: explore metrics with PromQL, browse metrics and labels, see target health, and save queries for dashboards and alerts. SanjayaWatch does not store metrics.

## 2. Scope

**In scope**
- PromQL explorer with instant and range queries, time picker and step control
- Metric and label browser with search; query history
- Targets and scrape health page; active Prometheus alerts (read-only)
- Saved metric queries reusable as dashboard cards and alert rules
- Server-side proxy with time-range, step and series caps, plus a short-lived cache

**Out of scope** (and where it lives instead)
- Storing or scraping metrics → Prometheus does that
- Editing Prometheus rules or config → never

## 3. Roles & permissions

Authentication is deferred ([ADR-0003](../../adr/0003-defer-authentication.md)): today every action is available to the local operator, resolved through the `get_actor` dependency. Planned once roles exist: admin and editor can change, viewer can read, and protected environments need an explicit grant.

## 4. Key flows

- Open explorer → pick a Prometheus source (resolved for the selected environment) → write PromQL → chart → "Save as question" or "Add to dashboard".

## 5. Code locations

| Layer | Path |
|---|---|
| Table models | `apps/api/src/sanjayawatch/models/metrics.py` |
| Schemas | `apps/api/src/sanjayawatch/schemas/metrics.py` |
| Router | `apps/api/src/sanjayawatch/routers/metrics.py` |
| Service | `apps/api/src/sanjayawatch/services/metrics.py` |
| Repository | `apps/api/src/sanjayawatch/repositories/metrics.py` |
| Jobs | `apps/api/src/sanjayawatch/workers/metrics.py` |
| Web pages | `apps/web/app/(app)/w/[workspace]/e/[environment]/metrics/` |
| Web components | `apps/web/components/metrics/` |
| Tests | `apps/api/tests/metrics/`, `apps/web/e2e/metrics.spec.ts` |

## 6. Data model

Every table also has `id` (bigint), `public_id` (UUIDv7), `created_at` and `updated_at`.

| Table | Purpose | Key columns | Personal or sensitive data? |
|---|---|---|---|
| `saved_metric_queries` | Named PromQL queries | `workspace_id`, `source_id`, `name`, `expr`, `default_range`, `legend_format` | no |

## 7. API

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/v1/workspaces/{workspace}/environments/{environment}/metrics/{source}/query` | instant query |
| POST | `/api/v1/workspaces/{workspace}/environments/{environment}/metrics/{source}/query-range` | range query |
| GET | `/api/v1/workspaces/{workspace}/environments/{environment}/metrics/{source}/labels` | metric names, labels, values |
| GET | `/api/v1/workspaces/{workspace}/environments/{environment}/metrics/{source}/targets` | scrape targets and health |
| GET / POST | `/api/v1/workspaces/{workspace}/metric-queries` | saved queries |

Errors use RFC 9457 Problem Details with codes prefixed `metrics.` (for example `metrics.not_found`).

## 8. Background jobs, events & realtime

None.

## 9. Configuration

Names only. Never put values here.

| Env var | Purpose |
|---|---|
| `SANJAYAWATCH_PROMQL_MAX_SERIES` | Series cap per query |
| `SANJAYAWATCH_PROMQL_MAX_RANGE_DAYS` | Longest range allowed |

## 10. Security & privacy

- The browser never talks to Prometheus; credentials stay on the server.
- Only read endpoints of the Prometheus HTTP API are proxied (allow-list).
- Query runs are recorded in `query_runs`.

## 11. Observability

To be defined when the module is built: key metrics, log events and alert → runbook links.

## 12. Testing

To be written with the module. How to run: `uv run pytest tests/metrics` · `bunx playwright test e2e/metrics.spec.ts`

## 13. Known limitations & tech debt

- Depends on the retention and performance of the user's Prometheus.

## 14. Roadmap

- Loki, InfluxDB, CloudWatch sources
- OpenTelemetry ingestion
- PromQL autocomplete and linting

## 15. Related

- [Product overview](../../overview/product.md) · [Architecture](../../overview/architecture.md)
- ADRs: [0002](../../adr/0002-core-architecture-decisions.md), [0003](../../adr/0003-defer-authentication.md)
- Change records: [changes/](./changes/)
