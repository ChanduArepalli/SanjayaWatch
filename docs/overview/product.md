# SanjayaWatch — product overview

**Last reviewed:** 2026-12-10 · **Status:** specification, pre-build

## What it is

One self-hosted place to watch the systems a team already runs. A team creates a **workspace** for a
product, adds its **environments** (prod, staging, anything else), connects each environment's
databases, servers and Prometheus, and then explores, charts, alerts and investigates — switching
environment from a drop-down without rebuilding anything.

Deployment model: **self-hosted, one organisation per install**, Docker only.
Licence: **Apache-2.0**.

## The idea that holds it together: sources are named once, resolved per environment

A dashboard card does not point at "the prod orders database". It points at a **source name** such as
`main-db` or `edge-nginx`. Each environment maps that name to its own real connection. Switching the
environment drop-down re-resolves every card, alert and log view. This is what makes:

- one dashboard work for prod, staging and any new environment;
- export / import safe — a bundle contains source *names* and queries, never connection details;
- "set primary" simple — the primary database of an environment is the default source for new queries.

## Features in the first version

| # | Feature | What the user gets | Module |
|---|---|---|---|
| 1 | Workspaces and environments | Workspace per product; environments added at workspace level; global switcher; protected flag and colour for prod | [workspaces](../modules/workspaces/README.md) |
| 2 | Connections | Per environment: several databases (one primary), SSH hosts, Prometheus; test button; health status; encrypted secrets | [connections](../modules/connections/README.md) |
| 3 | Nginx logs | Point at a host and path over SSH; pick or define the log format; parsed table, filters, live tail, derived traffic metrics | [log-streams](../modules/log-streams/README.md) |
| 4 | Prometheus | PromQL explorer, metric and label browser, target health, saved queries | [metrics](../modules/metrics/README.md) |
| 5 | Security monitoring | Detections from logs, metrics and SanjayaWatch's own audit trail; event timeline; open → acknowledged → resolved flow | [security-monitoring](../modules/security-monitoring/README.md) |
| 6 | Dashboards | Collections, dashboards, pages, cards (charts, tables, stats), filters, auto-refresh, export / import | [dashboards](../modules/dashboards/README.md) |
| 7 | Alerting | Rules on SQL, PromQL, log patterns and uptime; Slack, email, webhook; silences | [alerting](../modules/alerting/README.md) |
| 8 | Uptime checks | HTTP, TCP and TLS-expiry probes per environment; status timeline and uptime percentage | [uptime-checks](../modules/uptime-checks/README.md) |
| 9 | AI assist | Natural language to SQL / PromQL drafts, query explanation, anomaly summaries; off by default | [ai-assist](../modules/ai-assist/README.md) |

Authentication, users and roles are **deferred** ([ADR-0003](../adr/0003-defer-authentication.md)).

## Recommended enterprise standards

What larger adopters will ask for. Items marked **v1** are designed in from the start; the rest are
sequenced in the roadmap.

### Security
- **v1** Secrets encrypted at rest with envelope encryption; write-only in the UI and API.
- **v1** Read-only access to monitored systems; statement timeout, row cap and query audit on every run.
- **v1** SSH with keys only, pinned host keys, a dedicated low-privilege user, allow-listed paths and fixed command templates.
- **v1** Append-only audit log of every connection change, query run, export and import.
- **v1** Outbound-request guard for uptime checks and webhooks (blocks cloud metadata and link-local addresses).
- Later: login with MFA, SSO (OIDC, then SAML), SCIM provisioning, API tokens with scopes, IP allow-list, session management.
- Later: external secret stores (HashiCorp Vault, cloud KMS) behind the same interface.
- Target: OWASP ASVS Level 2; OWASP Top 10 for LLM applications for AI assist.

### Access and governance (arrives with auth)
- Roles per workspace (admin, editor, viewer) plus **per-environment access**, so production can be restricted.
- Protected environments: confirmation before ad-hoc queries, optional approval, stricter limits.
- Column masking rules for personal data in query results (emails, phones, tokens).
- Retention period for every stored data type, enforced by a scheduled job. DPDP Act 2023 baseline, GDPR-ready.

### Reliability and operations
- **v1** Everything in Docker; health and readiness endpoints; structured logs with a request id.
- **v1** SanjayaWatch monitors itself: its own `/metrics` endpoint and a built-in "SanjayaWatch health" dashboard.
- **v1** Backups documented and one restore tested before the first release.
- Later: stateless API and workers that scale by replica; high-availability guide.

### Interoperability
- **v1** Versioned REST API under `/api/v1` with an OpenAPI schema; RFC 9457 errors.
- **v1** Versioned, documented export format for dashboards.
- Later: dashboards-as-code (CLI and Git sync), Terraform provider, more data sources through a documented source interface (MySQL / MariaDB, ClickHouse, Loki, Elasticsearch, CloudWatch).
- Later: OpenTelemetry ingestion.

### Open-source hygiene
- **v1** `LICENSE`, `NOTICE`, `CONTRIBUTING.md` (DCO sign-off), `SECURITY.md` with private reporting.
- **v1** Permissive dependencies only; licence checked per dependency.
- **v1** No telemetry. If usage statistics are ever added they are opt-in and documented.
- Before 1.0: Code of Conduct, semantic versioning, signed container images, SBOM per release, dependency and image scanning in CI, OpenSSF Scorecard.

### Product quality
- **v1** Accessibility to WCAG 2.2 AA; all strings through an i18n layer; dark and light themes.
- **v1** Every alert carries a runbook link.

## Roadmap

| Phase | Outcome | Contents |
|---|---|---|
| 0 — Foundation | Repo runs in Docker | Scaffold, standards, specs, health endpoint *(done)*; web app shell, database layer, migrations, CI |
| 1 — Connect *(done for PostgreSQL)* | A workspace with environments and working connections | workspaces, connections (PostgreSQL first), secrets encryption, audit log, environment switcher |
| 2 — See | First useful screens | SQL explorer, Prometheus explorer, Nginx log view and live tail |
| 3 — Dashboards *(live charts, refresh timers, pages, cards, SQL variables, shared caching, export / import done; filter bar UI, TV mode pending)* | Shareable dashboards | cards, pages, filters, caching, export / import |
| 4 — React | Be told when something breaks | alerting, notifications, uptime checks |
| 5 — Protect | Security view | detections, security events, investigation flow |
| 6 — Assist | AI help | natural language to query, explanations, summaries |
| 7 — Teams | Multi-user | auth, MFA, roles, per-environment access, SSO |

## Assumption to confirm

"Prometheus access and monitoring of security tracking flow" is read here as two things: Prometheus as
a data source (feature 4), and a security-monitoring area fed by logs, metrics and the audit trail
(feature 5). If it means something narrower — for example only tracking who accessed Prometheus — the
security-monitoring spec should shrink accordingly.
