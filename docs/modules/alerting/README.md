# Alerting module

| | |
|---|---|
| **Status** | planned |
| **Owner** | @chanduarepalli |
| **Last reviewed** | 2026-12-10 |
| **Current version** | see [CHANGELOG](./CHANGELOG.md) |
| **Depends on** | dashboards (questions), metrics, log-streams, uptime-checks, notifications |
| **Used by** | security-monitoring |

## 1. Summary

Alert rules evaluate a query on a schedule per environment and notify people through Slack, email or webhooks when a condition holds. Includes silences and an alert history.

## 2. Scope

**In scope**
- Rule sources: SQL returning a number, PromQL, log pattern rate, uptime check state
- Conditions: threshold, change versus previous period, no data
- Evaluation interval, "for" duration before firing, severity, labels, runbook link (required)
- States: ok → pending → firing → resolved; no-data handling
- Enabled per environment; one rule definition for all environments
- Channels: email, Slack incoming webhook, generic webhook with HMAC signature
- Grouping and repeat interval to avoid notification storms
- Silences and maintenance windows
- Alert history and a current-alerts page
- "Create alert" from any dashboard card

**Out of scope** (and where it lives instead)
- On-call schedules and escalation → later
- Delivery internals → notifications

## 3. Roles & permissions

Authentication is deferred ([ADR-0003](../../adr/0003-defer-authentication.md)): today every action is available to the local operator, resolved through the `get_actor` dependency. Planned once roles exist: admin and editor can change, viewer can read, and protected environments need an explicit grant.

## 4. Key flows

- Evaluator tick → resolve source for each enabled environment → run through the query runner → update state → on transition, enqueue notifications.
- Resolved notifications are sent when a firing alert returns to ok.

## 5. Code locations

| Layer | Path |
|---|---|
| Table models | `apps/api/src/sanjayawatch/models/alerting.py` |
| Schemas | `apps/api/src/sanjayawatch/schemas/alerting.py` |
| Router | `apps/api/src/sanjayawatch/routers/alerting.py` |
| Service | `apps/api/src/sanjayawatch/services/alerting.py` |
| Repository | `apps/api/src/sanjayawatch/repositories/alerting.py` |
| Jobs | `apps/api/src/sanjayawatch/workers/alerting.py` |
| Web pages | `apps/web/app/(app)/w/[workspace]/e/[environment]/alerting/` |
| Web components | `apps/web/components/alerting/` |
| Tests | `apps/api/tests/alerting/`, `apps/web/e2e/alerting.spec.ts` |

## 6. Data model

Every table also has `id` (bigint), `public_id` (UUIDv7), `created_at` and `updated_at`.

| Table | Purpose | Key columns | Personal or sensitive data? |
|---|---|---|---|
| `alert_rules` | Rule definitions | `workspace_id`, `name`, `kind`, `question_id` or `expr`, `condition` jsonb, `interval_seconds`, `for_seconds`, `severity`, `runbook_url`, `environments` (enabled list) | no |
| `alert_events` | State changes | `rule_id`, `environment_id`, `state`, `value`, `started_at`, `ended_at` | no |
| `silences` | Mutes | `workspace_id`, `matchers` jsonb, `starts_at`, `ends_at`, `reason` | no |
| `notification_channels` | Where to send | `workspace_id`, `kind`, `name`, `config` jsonb (secrets encrypted) | email addresses |

## 7. API

| Method | Path | Purpose |
|---|---|---|
| GET / POST | `/api/v1/workspaces/{workspace}/alert-rules` | list / create |
| PATCH / DELETE | `/api/v1/workspaces/{workspace}/alert-rules/{rule}` | update / remove |
| POST | `/api/v1/workspaces/{workspace}/environments/{environment}/alert-rules/{rule}/test` | evaluate once without notifying |
| GET | `/api/v1/workspaces/{workspace}/environments/{environment}/alerts` | current and past alerts |
| GET / POST / DELETE | `/api/v1/workspaces/{workspace}/silences` | manage silences |
| GET / POST | `/api/v1/workspaces/{workspace}/notification-channels` | manage channels; `POST …/test` sends a test message |

Errors use RFC 9457 Problem Details with codes prefixed `alerting.` (for example `alerting.not_found`).

## 8. Background jobs, events & realtime

| Name | Trigger | What it does | Retries |
|---|---|---|---|
| `alerts_evaluate` | per rule interval (min 30 s) | Evaluates rules, updates state | next tick |
| `alerts_notify` | state transition | Sends through channels | 3 retries with back-off |

## 9. Configuration

Names only. Never put values here.

| Env var | Purpose |
|---|---|
| `SANJAYAWATCH_ALERT_MIN_INTERVAL_SECONDS` | Lowest allowed evaluation interval |

## 10. Security & privacy

- Webhook and Slack URLs are secrets (encrypted, write-only).
- Outbound-address guard on webhooks; payloads signed with HMAC.
- Notifications contain values and labels, never query results with rows.
- Audit events: rule, channel and silence changes.

## 11. Observability

To be defined when the module is built: key metrics, log events and alert → runbook links.

## 12. Testing

To be written with the module. How to run: `uv run pytest tests/alerting` · `bunx playwright test e2e/alerting.spec.ts`

## 13. Known limitations & tech debt

- Single evaluator instance in the first version (leader lock in Redis).

## 14. Roadmap

- PagerDuty, Opsgenie, Microsoft Teams, Telegram
- Escalation policies and on-call
- Anomaly-based conditions

## 15. Related

- [Product overview](../../overview/product.md) · [Architecture](../../overview/architecture.md)
- ADRs: [0002](../../adr/0002-core-architecture-decisions.md), [0003](../../adr/0003-defer-authentication.md)
- Change records: [changes/](./changes/)
