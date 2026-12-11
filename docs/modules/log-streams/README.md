# Log Streams module

| | |
|---|---|
| **Status** | design updated 2026-12-11; build starting |
| **Owner** | @chanduarepalli |
| **Last reviewed** | 2026-12-11 |
| **Current version** | see [CHANGELOG](./CHANGELOG.md) |
| **Depends on** | connections (SSH hosts) |
| **Used by** | dashboards, alerting, security-monitoring |

## 1. Summary

Makes log files usable two ways: **upload** a log file into SanjayaWatch, or connect **Nginx access
and error logs over SSH**. Either way you get a parsed, filterable view, live tail in the browser, and
traffic metrics that dashboards and alerts can use. Everything is configured in the UI — upload a
file, or set host, path and format.

## 2. Scope

**In scope**
- **Upload slice** — upload a log file; it is stored under the `./media` volume, parsed to a columnar
  dataset (Parquet) and made queryable with SQL (DuckDB), filters, tables and charts. No SSH needed.
- **SSH slice** — log source = SSH host source + file path or glob + format + optional ingestion
- Formats: Nginx combined, Nginx error, JSON lines, and custom patterns built in a format editor with a live preview against sample lines
- Read the format from the server: parse `log_format` from the Nginx config on request
- Live tail over a held SSH session, streamed to the browser over **SSE**; pause, filter, highlight
- Last-*N* lines and header-line snapshots over SSH
- Search a time window on the server, including rotated and gzip files, with size and time limits
- Optional ingestion into SanjayaWatch storage with retention, for dashboards, alerts and detections
- Derived fields: status class, request time buckets, path template, user agent family
- Built-in Nginx overview: request rate, error rate, p50 / p95 / p99 request time, top paths, top clients, bytes

**Out of scope** (and where it lives instead)
- Changing Nginx configuration → never
- Detections → security-monitoring
- Other log types (application, system) → later

## 2a. Storage decision (2026-12-11)

**Hybrid**, by data path:

- **Uploads and live-tail snapshots → `./media`** (a Docker **bind mount**, `./media:/app/media`).
  Raw file under `media/logs/<source>/raw/…`, parsed **Parquet** beside it. Queried in-process with
  **DuckDB** (MIT) — "SQL over files", reusing the result-table / visualisation surface. DuckDB runs
  read-only. Chosen over KORE FileFormat (single-author, unproven, non-credible benchmarks, commits
  build artifacts) — DuckDB is the mature, permissively-licensed columnar engine.
- **Continuous SSH ingestion → PostgreSQL** `log_entries` (partitioned by day, `retention_days`), as
  below. Suits the always-on, dashboard/alert-fed path.

Transport for live tail is **SSE** (one-way, no Socket.IO/Redis-stream dependency) — this supersedes
the earlier Socket.IO note.

## 3. Roles & permissions

Authentication is deferred ([ADR-0003](../../adr/0003-defer-authentication.md)): today every action is available to the local operator, resolved through the `get_actor` dependency. Planned once roles exist: admin and editor can change, viewer can read, and protected environments need an explicit grant.

## 4. Key flows

- **Upload** → choose a log source (or create an `upload` one) → drop a file → pick/confirm format →
  SanjayaWatch parses it to Parquet under `./media` → opens as a dataset you can filter, table and
  query (DuckDB).
- Add SSH log source → pick SSH host → enter path → SanjayaWatch reads the last 50 lines and proposes a format → confirm.
- Live tail → a fixed `tail -F` template runs on the host over the system `ssh` client → lines stream to the browser over **SSE**; the stream closes when the viewer leaves.
- Ingestion on → worker tracks file offset and inode, survives rotation, writes parsed rows to Postgres in batches.

## 5. Code locations

| Layer | Path |
|---|---|
| Table models | `apps/api/src/sanjayawatch/models/log_streams.py` |
| Schemas | `apps/api/src/sanjayawatch/schemas/log_streams.py` |
| Router | `apps/api/src/sanjayawatch/routers/log_streams.py` |
| Service | `apps/api/src/sanjayawatch/services/log_streams.py` |
| Parser / DuckDB | `apps/api/src/sanjayawatch/services/log_parsing.py`, `services/log_duckdb.py` |
| Repository | `apps/api/src/sanjayawatch/repositories/log_streams.py` |
| Jobs | `apps/api/src/sanjayawatch/workers/log_streams.py` |
| Web pages | `apps/web/app/w/[workspace]/e/[environment]/log-streams/` |
| Web components | `apps/web/components/log-streams/` |
| Tests | `apps/api/tests/log_streams/`, `apps/web/e2e/log-streams.spec.ts` |

## 6. Data model

Every table also has `id` (bigint), `public_id` (UUIDv7), `created_at` and `updated_at`.

| Table | Purpose | Key columns | Personal or sensitive data? |
|---|---|---|---|
| `log_formats` | Reusable parsing definitions | `workspace_id`, `name`, `kind`, `pattern`, `field_map` jsonb | no |
| `log_sources` | What to read and how | `workspace_id`, `source_id` (SSH host, null for upload), `engine` (`upload`/`ssh`), `environment_id`, `path`, `format_id`, `ingest_enabled`, `retention_days`, `mask_ips` | no |
| `log_datasets` | One parsed upload or tail snapshot (media path) | `log_source_id`, `environment_id` (null for upload), `raw_path`, `parquet_path`, `format_id`, `rows`, `bytes` | IP addresses, user agents, URLs |
| `log_offsets` | Ingestion position per file | `log_source_id`, `inode`, `offset` | no |
| `log_entries` | Parsed lines (SSH ingestion), partitioned by day | `log_source_id`, `ts`, `status`, `method`, `path`, `request_time`, `bytes`, `client_ip`, `user_agent`, `raw` | IP addresses, user agents, URLs |

## 7. API

| Method | Path | Purpose |
|---|---|---|
| GET / POST | `/api/v1/workspaces/{workspace}/log-sources` | list / create |
| PATCH / DELETE | `/api/v1/workspaces/{workspace}/log-sources/{log_source}` | update / remove |
| POST | `/api/v1/workspaces/{workspace}/log-sources/preview` | sample lines + proposed format |
| POST | `/api/v1/workspaces/{workspace}/log-sources/{log_source}/upload` | upload a file → parse → dataset (media/Parquet) |
| GET | `/api/v1/workspaces/{workspace}/log-sources/{log_source}/datasets` | list parsed datasets |
| POST | `/api/v1/workspaces/{workspace}/log-datasets/{dataset}/query` | DuckDB SQL over the dataset (read-only) |
| GET | `/api/v1/workspaces/{workspace}/environments/{environment}/log-sources/{log_source}/entries` | search Postgres entries (cursor pagination) |
| GET | `/api/v1/workspaces/{workspace}/environments/{environment}/log-sources/{log_source}/stats` | traffic metrics for a time range |
| GET | `/api/v1/workspaces/{workspace}/environments/{environment}/log-sources/{log_source}/tail` (SSE) | live tail |
| GET | `/api/v1/workspaces/{workspace}/environments/{environment}/log-sources/{log_source}/head` / `/last?lines=N` | header line / last-N snapshot |

Errors use RFC 9457 Problem Details with codes prefixed `log_streams.` (for example `log_streams.not_found`).

## 8. Background jobs, events & realtime

| Name | Trigger | What it does | Retries |
|---|---|---|---|
| `log_tail` | viewer opens the SSE stream | Runs the fixed `tail -F` template and forwards lines | reconnect with back-off |
| `log_ingest` | continuous per enabled source | Parses and stores new lines in Postgres | resume from offset |
| `log_retention` | daily | Drops partitions older than `retention_days` | next run |

## 9. Configuration

Names only. Never put values here.

| Env var | Purpose |
|---|---|
| `SANJAYAWATCH_MEDIA_DIR` | Base directory for the `./media` bind mount (uploads, parsed Parquet, tail snapshots) |
| `SANJAYAWATCH_LOG_UPLOAD_MAX_BYTES` | Upper bound for an uploaded log file |
| `SANJAYAWATCH_LOG_SEARCH_MAX_BYTES` | Upper bound for a server-side search |
| `SANJAYAWATCH_LOG_INGEST_MAX_LINES_PER_SECOND` | Ingestion rate limit per source |

## 10. Security & privacy

- Fixed command templates with validated arguments — no free-form shell; arguments passed as an argv after `--`. Paths must match an allow-list configured on the SSH host source.
- SSH: key-only (`BatchMode=yes`, `PasswordAuthentication=no`), pinned host key via per-connection `known_hosts`, `StrictHostKeyChecking=yes`; a dedicated SSH user with read access to the log directory only.
- Uploads: size-capped, filename sanitised, stored only under the `media` mount; DuckDB runs read-only over the parsed Parquet.
- Optional IP masking at ingestion; retention is mandatory when ingestion is on.
- Log lines are untrusted input: always escaped in the UI and never interpreted.
- Audit events: log source changes, uploads, live-tail sessions on protected environments.

## 11. Observability

To be defined when the module is built: key metrics, log events and alert → runbook links.

## 12. Testing

To be written with the module. How to run: `uv run pytest tests/log_streams` · `bunx playwright test e2e/log-streams.spec.ts`

## 13. Known limitations & tech debt

- PostgreSQL storage suits modest ingestion volumes; a rate limit protects the instance. Large ad-hoc files are better uploaded (media/Parquet/DuckDB).
- One SSH session per tailed file.

## 14. Roadmap

- Application and system logs, journald, Docker logs
- Agent or syslog / OpenTelemetry push for hosts without SSH
- GeoIP enrichment
- ClickHouse backend

## 15. Related

- [Product overview](../../overview/product.md) · [Architecture](../../overview/architecture.md)
- ADRs: [0002](../../adr/0002-core-architecture-decisions.md), [0003](../../adr/0003-defer-authentication.md)
- Change records: [changes/](./changes/)
