# Uptime Checks module

| | |
|---|---|
| **Status** | planned |
| **Owner** | @chanduarepalli |
| **Last reviewed** | 2026-12-10 |
| **Current version** | see [CHANGELOG](./CHANGELOG.md) |
| **Depends on** | workspaces, alerting |
| **Used by** | dashboards, alerting |

## 1. Summary

Scheduled probes that answer "is it up?" for each environment: HTTP(S), TCP and TLS-certificate expiry, with response times, a status timeline and uptime percentage.

## 2. Scope

**In scope**
- Check types: HTTP(S) (method, headers, expected status, body contains), TCP port, TLS certificate expiry
- One check definition with a target per environment (URL per environment)
- Interval (min 30 s), timeout, retries before marking down
- Status timeline, uptime percentage (24 h / 7 d / 30 d), response-time chart
- Incidents: consecutive failures grouped with start, end and duration
- Results available as a dashboard question and as an alert source

**Out of scope** (and where it lives instead)
- Multi-step browser checks → later
- Probes from several regions → later

## 3. Roles & permissions

Authentication is deferred ([ADR-0003](../../adr/0003-defer-authentication.md)): today every action is available to the local operator, resolved through the `get_actor` dependency. Planned once roles exist: admin and editor can change, viewer can read, and protected environments need an explicit grant.

## 4. Key flows

- Scheduler enqueues due checks → worker probes → stores result → state change opens or closes an incident → alerting notified.

## 5. Code locations

| Layer | Path |
|---|---|
| Table models | `apps/api/src/sanjayawatch/models/uptime_checks.py` |
| Schemas | `apps/api/src/sanjayawatch/schemas/uptime_checks.py` |
| Router | `apps/api/src/sanjayawatch/routers/uptime_checks.py` |
| Service | `apps/api/src/sanjayawatch/services/uptime_checks.py` |
| Repository | `apps/api/src/sanjayawatch/repositories/uptime_checks.py` |
| Jobs | `apps/api/src/sanjayawatch/workers/uptime_checks.py` |
| Web pages | `apps/web/app/(app)/w/[workspace]/e/[environment]/uptime-checks/` |
| Web components | `apps/web/components/uptime-checks/` |
| Tests | `apps/api/tests/uptime_checks/`, `apps/web/e2e/uptime-checks.spec.ts` |

## 6. Data model

Every table also has `id` (bigint), `public_id` (UUIDv7), `created_at` and `updated_at`.

| Table | Purpose | Key columns | Personal or sensitive data? |
|---|---|---|---|
| `uptime_checks` | Definitions | `workspace_id`, `name`, `kind`, `config` jsonb, `interval_seconds`, `timeout_ms`, `retries` | no |
| `uptime_targets` | Target per environment | `check_id`, `environment_id`, `target`, `is_enabled` | no |
| `uptime_results` | Probe results, partitioned by day | `target_id`, `ts`, `is_up`, `response_ms`, `status_code`, `error` | no |
| `uptime_incidents` | Downtime periods | `target_id`, `started_at`, `ended_at`, `reason` | no |

## 7. API

| Method | Path | Purpose |
|---|---|---|
| GET / POST | `/api/v1/workspaces/{workspace}/uptime-checks` | list / create |
| PATCH / DELETE | `/api/v1/workspaces/{workspace}/uptime-checks/{check}` | update / remove |
| POST | `/api/v1/workspaces/{workspace}/environments/{environment}/uptime-checks/{check}/run` | probe now |
| GET | `/api/v1/workspaces/{workspace}/environments/{environment}/uptime-checks/{check}/results` | timeline and stats |
| GET | `/api/v1/workspaces/{workspace}/environments/{environment}/uptime-incidents` | incidents |

Errors use RFC 9457 Problem Details with codes prefixed `uptime_checks.` (for example `uptime_checks.not_found`).

## 8. Background jobs, events & realtime

| Name | Trigger | What it does | Retries |
|---|---|---|---|
| `uptime_schedule` | every 10 s | Enqueues due probes | next tick |
| `uptime_probe` | per check | Runs the probe, stores the result | per-check retries |
| `uptime_retention` | daily | Drops old result partitions | next run |

## 9. Configuration

Names only. Never put values here.

| Env var | Purpose |
|---|---|
| `SANJAYAWATCH_UPTIME_RESULT_RETENTION_DAYS` | Retention for raw results |
| `SANJAYAWATCH_UPTIME_ALLOW_PRIVATE_TARGETS` | Allow private-network targets (on by default for self-hosted) |

## 10. Security & privacy

- Outbound-address guard: link-local and cloud-metadata addresses are always blocked; redirects are re-validated.
- Request headers may hold tokens — stored encrypted, never shown again.
- Response bodies are not stored; only status, timing and a short error.

## 11. Observability

To be defined when the module is built: key metrics, log events and alert → runbook links.

## 12. Testing

To be written with the module. How to run: `uv run pytest tests/uptime_checks` · `bunx playwright test e2e/uptime-checks.spec.ts`

## 13. Known limitations & tech debt

- Probes run from the SanjayaWatch host only, so a network problem there looks like downtime.

## 14. Roadmap

- DNS and ICMP checks
- Remote probe agents
- Public status page
- Heartbeat (cron job) monitoring

## 15. Related

- [Product overview](../../overview/product.md) · [Architecture](../../overview/architecture.md)
- ADRs: [0002](../../adr/0002-core-architecture-decisions.md), [0003](../../adr/0003-defer-authentication.md)
- Change records: [changes/](./changes/)
