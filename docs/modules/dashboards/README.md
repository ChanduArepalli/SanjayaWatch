# Dashboards module

| | |
|---|---|
| **Status** | in development — API and web UI built |
| **Owner** | @chanduarepalli |
| **Last reviewed** | 2026-12-10 |
| **Current version** | see [CHANGELOG](./CHANGELOG.md) |
| **Depends on** | connections, metrics, log-streams, uptime-checks |
| **Used by** | alerting, ai-assist |

## 1. Summary

Metabase-style dashboards: saved questions shown as charts, tables and stats on dashboard pages, organised in collections, with filters and auto-refresh. Dashboards can be exported and imported for sharing — with or without queries, never with configuration.

**Built so far (2026-12-10).** The API and web UI are built and tested for SQL questions, live refresh intervals, dashboards, pages, cards and layout. In the browser: SQL explorer with schema browser and live chart preview, line / area / bar / donut / number / table views with hover tooltips and a table view for every chart, per-card refresh countdown, dashboard-wide pause and refresh-all, drag to reorder and resize from the card menu. Not built yet: variables and filters, collections, version history, export / import, and server-side caching (each open dashboard runs its own queries).

## 2. Scope

**In scope**
- SQL explorer: editor, schema browser, results table, "visualise" step, save as question
- Questions: SQL, PromQL, log or uptime query + visualisation settings; reusable across dashboards
- Visualisations: line, area, bar, stacked bar, pie / donut, stat with trend, gauge, table, heatmap
- Dashboards with pages (tabs), a responsive grid, text cards and section headings
- Filters and variables (time range, text, list from a query) passed as bound parameters
- Auto-refresh, per-card cache duration, full-screen mode
- Collections (folders), favourites, search
- Version history with restore
- Export / import (see below)
- Duplicate dashboard, page or card

**Out of scope** (and where it lives instead)
- Connection management → connections
- Alert rules → alerting (created from a card with one click)

## 3. Roles & permissions

Authentication is deferred ([ADR-0003](../../adr/0003-defer-authentication.md)): today every action is available to the local operator, resolved through the `get_actor` dependency. Planned once roles exist: admin and editor can change, viewer can read, and protected environments need an explicit grant.

## 4. Key flows

- Build: explorer → save question → add to dashboard page → arrange on grid.
- Export: choose **layout only** (cards, positions, visual settings, source names) or **full** (also queries and variables). Connections, hosts, credentials and environment mappings are never included.
- Import: upload bundle → validation → map each source name to a workspace source (auto-matched by name and kind) → preview → created as a draft dashboard.

### Export bundle

```json
{
  "format": "sanjayawatch.dashboard/v1",
  "mode": "full",
  "exported_at": "2026-12-10T12:00:00Z",
  "dashboard": { "name": "API health", "pages": [ { "name": "Overview", "cards": [ "…" ] } ] },
  "questions": [ { "ref": "q1", "kind": "sql", "source": "main-db", "query": "…", "visualisation": { "type": "line" } } ],
  "sources": [ { "name": "main-db", "kind": "database", "engine": "postgresql" } ],
  "checksum": "sha256:…"
}
```

- `mode: "layout"` omits `query` and variable defaults.
- `sources` lists names and kinds only, so the importer knows what to map.
- The format is versioned; older versions stay importable.

## 5. Code locations

| Layer | Path |
|---|---|
| Table models | `apps/api/src/sanjayawatch/models/dashboards.py` |
| Schemas | `apps/api/src/sanjayawatch/schemas/dashboards.py` |
| Router | `apps/api/src/sanjayawatch/routers/dashboards.py` |
| Service | `apps/api/src/sanjayawatch/services/dashboards.py` |
| Repository | `apps/api/src/sanjayawatch/repositories/dashboards.py` |
| Jobs | `apps/api/src/sanjayawatch/workers/dashboards.py` |
| Web pages | `apps/web/app/(app)/w/[workspace]/e/[environment]/dashboards/` |
| Web components | `apps/web/components/dashboards/` |
| Tests | `apps/api/tests/dashboards/`, `apps/web/e2e/dashboards.spec.ts` |

## 6. Data model

Every table also has `id` (bigint), `public_id` (UUIDv7), `created_at` and `updated_at`.

| Table | Purpose | Key columns | Personal or sensitive data? |
|---|---|---|---|
| `collections` | Folders | `workspace_id`, `parent_id`, `name` | no |
| `questions` | Saved queries + visualisation | `workspace_id`, `collection_id`, `kind`, `source_id`, `query`, `variables` jsonb, `visualisation` jsonb, `cache_seconds` | no |
| `dashboards` | Dashboards | `workspace_id`, `collection_id`, `name`, `description`, `is_draft`, `refresh_seconds` | no |
| `dashboard_pages` | Tabs | `dashboard_id`, `name`, `position` | no |
| `cards` | Placed items | `page_id`, `question_id` (nullable for text), `layout` jsonb, `overrides` jsonb | no |
| `dashboard_versions` | History | `dashboard_id`, `version`, `snapshot` jsonb | no |

## 7. API

| Method | Path | Purpose |
|---|---|---|
| GET / POST | `/api/v1/workspaces/{workspace}/questions` | list / create |
| POST | `/api/v1/workspaces/{workspace}/environments/{environment}/questions/{question}/run` | run with variables |
| GET / POST | `/api/v1/workspaces/{workspace}/dashboards` | list / create |
| GET / PATCH / DELETE | `/api/v1/workspaces/{workspace}/dashboards/{dashboard}` | read / update / archive |
| POST | `/api/v1/workspaces/{workspace}/environments/{environment}/dashboards/{dashboard}/data` | run all cards of a page |
| POST | `/api/v1/workspaces/{workspace}/dashboards/{dashboard}/export` | bundle (`mode`: layout or full) |
| POST | `/api/v1/workspaces/{workspace}/dashboards/import` | validate, map sources, create draft |
| GET / POST | `/api/v1/workspaces/{workspace}/dashboards/{dashboard}/versions` | history / restore |

Errors use RFC 9457 Problem Details with codes prefixed `dashboards.` (for example `dashboards.not_found`).

## 8. Background jobs, events & realtime

| Name | Trigger | What it does | Retries |
|---|---|---|---|
| `dashboard_cache_warm` | optional, per dashboard | Refreshes cached card results | next tick |

## 9. Configuration

Names only. Never put values here.

| Env var | Purpose |
|---|---|
| `SANJAYAWATCH_CARD_CACHE_DEFAULT_SECONDS` | Default cache duration for card results |

## 10. Security & privacy

- Exports never contain connections or secrets; a test asserts this against the bundle schema.
- Imported queries are untrusted: validated against the schema, size-limited, created as a draft and never run until a person opens the dashboard.
- All card queries go through the query runner (read-only, limits, audit).
- Audit events: export (with mode), import, publish, restore, delete.

## 11. Observability

To be defined when the module is built: key metrics, log events and alert → runbook links.

## 12. Testing

To be written with the module. How to run: `uv run pytest tests/dashboards` · `bunx playwright test e2e/dashboards.spec.ts`

## 13. Known limitations & tech debt

- Charts use the approved chart library only (Bklit UI); chart types outside it wait for a registry decision.

## 14. Roadmap

- Dashboards-as-code (CLI, Git sync)
- Scheduled email / PDF reports
- Public read-only links with expiry
- Drill-through and cross-filtering
- Template gallery (Nginx, PostgreSQL, uptime)

## 15. Related

- [Product overview](../../overview/product.md) · [Architecture](../../overview/architecture.md)
- ADRs: [0002](../../adr/0002-core-architecture-decisions.md), [0003](../../adr/0003-defer-authentication.md)
- Change records: [changes/](./changes/)
