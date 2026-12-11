# Security Monitoring module

| | |
|---|---|
| **Status** | planned |
| **Owner** | @chanduarepalli |
| **Last reviewed** | 2026-12-10 |
| **Current version** | see [CHANGELOG](./CHANGELOG.md) |
| **Depends on** | log-streams, metrics, admin-audit, alerting |
| **Used by** | dashboards |

## 1. Summary

Turns activity in logs, metrics and SanjayaWatch's own audit trail into security events, and gives a simple flow to triage them: open, acknowledge, resolve or mark as false positive.

## 2. Scope

**In scope**
- Detection rules with severity, written as declarative definitions (source, condition, window, threshold, grouping)
- Built-in rule pack for Nginx: login brute force, 401 / 403 bursts, scanner and exploit path signatures, path traversal and injection patterns, sudden traffic from a single client, unusual methods
- Rules on Prometheus queries (for example authentication failure counters)
- Rules on SanjayaWatch's own audit trail: connection or secret changes, exports, production queries, repeated failed connection tests
- Security events with evidence (sample log lines, query result), timeline, and status flow
- Security overview page: open events by severity, top offending clients, trend
- Watch lists: client IPs or paths to highlight (observe only)
- Events can notify through alerting channels

**Out of scope** (and where it lives instead)
- Blocking traffic or changing firewall rules → never (observe only)
- Full SIEM, endpoint or vulnerability scanning → out of scope

## 3. Roles & permissions

Authentication is deferred ([ADR-0003](../../adr/0003-defer-authentication.md)): today every action is available to the local operator, resolved through the `get_actor` dependency. Planned once roles exist: admin and editor can change, viewer can read, and protected environments need an explicit grant.

## 4. Key flows

- Detection job evaluates enabled rules per environment → matching groups create or update an event (deduplicated by rule + group key) → optional notification.
- Triage: open → acknowledged (with note) → resolved or false positive; every transition is audited.

## 5. Code locations

| Layer | Path |
|---|---|
| Table models | `apps/api/src/sanjayawatch/models/security_monitoring.py` |
| Schemas | `apps/api/src/sanjayawatch/schemas/security_monitoring.py` |
| Router | `apps/api/src/sanjayawatch/routers/security_monitoring.py` |
| Service | `apps/api/src/sanjayawatch/services/security_monitoring.py` |
| Repository | `apps/api/src/sanjayawatch/repositories/security_monitoring.py` |
| Jobs | `apps/api/src/sanjayawatch/workers/security_monitoring.py` |
| Web pages | `apps/web/app/(app)/w/[workspace]/e/[environment]/security-monitoring/` |
| Web components | `apps/web/components/security-monitoring/` |
| Tests | `apps/api/tests/security_monitoring/`, `apps/web/e2e/security-monitoring.spec.ts` |

## 6. Data model

Every table also has `id` (bigint), `public_id` (UUIDv7), `created_at` and `updated_at`.

| Table | Purpose | Key columns | Personal or sensitive data? |
|---|---|---|---|
| `detection_rules` | What to look for | `workspace_id`, `name`, `severity`, `kind` (log / metric / audit), `definition` jsonb, `is_enabled`, `is_builtin` | no |
| `security_events` | What was found | `workspace_id`, `environment_id`, `rule_id`, `group_key`, `status`, `first_seen_at`, `last_seen_at`, `count`, `evidence` jsonb | IP addresses, URLs |

## 7. API

| Method | Path | Purpose |
|---|---|---|
| GET / POST | `/api/v1/workspaces/{workspace}/detection-rules` | list / create |
| PATCH / DELETE | `/api/v1/workspaces/{workspace}/detection-rules/{rule}` | update / remove |
| GET | `/api/v1/workspaces/{workspace}/environments/{environment}/security-events` | list (cursor pagination, filters) |
| PATCH | `/api/v1/workspaces/{workspace}/environments/{environment}/security-events/{event}` | change status, add note |
| GET | `/api/v1/workspaces/{workspace}/environments/{environment}/security-overview` | summary for the overview page |

Errors use RFC 9457 Problem Details with codes prefixed `security_monitoring.` (for example `security_monitoring.not_found`).

## 8. Background jobs, events & realtime

| Name | Trigger | What it does | Retries |
|---|---|---|---|
| `detections_evaluate` | every 60 s | Runs enabled rules, upserts events | next tick |
| `security_events_retention` | daily | Removes resolved events past retention | next run |

## 9. Configuration

Names only. Never put values here.

| Env var | Purpose |
|---|---|
| `SANJAYAWATCH_SECURITY_EVENT_RETENTION_DAYS` | Retention for resolved events |

## 10. Security & privacy

- Evidence may contain personal data (IPs, URLs); it follows the log retention period.
- Built-in rules are versioned with the release; user edits create a copy.
- Audit events: rule changes, event status changes.

## 11. Observability

To be defined when the module is built: key metrics, log events and alert → runbook links.

## 12. Testing

To be written with the module. How to run: `uv run pytest tests/security_monitoring` · `bunx playwright test e2e/security-monitoring.spec.ts`

## 13. Known limitations & tech debt

- Log-based detections need ingestion enabled on the log source.
- Scope depends on the assumption recorded in the product overview — confirm before building.

## 14. Roadmap

- Rule import in Sigma format
- IP reputation and GeoIP enrichment
- Mapping to OWASP and MITRE ATT&CK
- Database audit-log sources

## 15. Related

- [Product overview](../../overview/product.md) · [Architecture](../../overview/architecture.md)
- ADRs: [0002](../../adr/0002-core-architecture-decisions.md), [0003](../../adr/0003-defer-authentication.md)
- Change records: [changes/](./changes/)
