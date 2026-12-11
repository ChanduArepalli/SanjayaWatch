# SanjayaWatch documentation

Docs live next to the code and change in the same PR as the code.

## Modules

| Module | Status | Owner | Docs | Last reviewed |
|---|---|---|---|---|
| workspaces | in development | @chanduarepalli | [README](./modules/workspaces/README.md) · [CHANGELOG](./modules/workspaces/CHANGELOG.md) | 2026-12-10 |
| connections | in development | @chanduarepalli | [README](./modules/connections/README.md) · [CHANGELOG](./modules/connections/CHANGELOG.md) | 2026-12-10 |
| log-streams | planned | @chanduarepalli | [README](./modules/log-streams/README.md) · [CHANGELOG](./modules/log-streams/CHANGELOG.md) | 2026-12-10 |
| metrics | planned | @chanduarepalli | [README](./modules/metrics/README.md) · [CHANGELOG](./modules/metrics/CHANGELOG.md) | 2026-12-10 |
| security-monitoring | planned | @chanduarepalli | [README](./modules/security-monitoring/README.md) · [CHANGELOG](./modules/security-monitoring/CHANGELOG.md) | 2026-12-10 |
| dashboards | in development | @chanduarepalli | [README](./modules/dashboards/README.md) · [CHANGELOG](./modules/dashboards/CHANGELOG.md) | 2026-12-10 |
| alerting | planned | @chanduarepalli | [README](./modules/alerting/README.md) · [CHANGELOG](./modules/alerting/CHANGELOG.md) | 2026-12-10 |
| uptime-checks | planned | @chanduarepalli | [README](./modules/uptime-checks/README.md) · [CHANGELOG](./modules/uptime-checks/CHANGELOG.md) | 2026-12-10 |
| ai-assist | planned | @chanduarepalli | [README](./modules/ai-assist/README.md) · [CHANGELOG](./modules/ai-assist/CHANGELOG.md) | 2026-12-10 |
| admin-audit | planned | @chanduarepalli | [README](./modules/admin-audit/README.md) · [CHANGELOG](./modules/admin-audit/CHANGELOG.md) | 2026-12-10 |
| notifications | planned | @chanduarepalli | [README](./modules/notifications/README.md) · [CHANGELOG](./modules/notifications/CHANGELOG.md) | 2026-12-10 |
| settings | planned | @chanduarepalli | [README](./modules/settings/README.md) · [CHANGELOG](./modules/settings/CHANGELOG.md) | 2026-12-10 |
| auth | deferred | @chanduarepalli | [README](./modules/auth/README.md) · [CHANGELOG](./modules/auth/CHANGELOG.md) | 2026-12-10 |
| users-roles | deferred | @chanduarepalli | [README](./modules/users-roles/README.md) · [CHANGELOG](./modules/users-roles/CHANGELOG.md) | 2026-12-10 |

Add a module: `scripts/new_module_docs.sh <module>` (kebab-case name), then add a row above.

## Overview

- [Product overview, enterprise standards and roadmap](./overview/product.md)
- [Metabase as the product reference (gaps and licence rule)](./overview/metabase-reference.md)
- [Architecture](./overview/architecture.md)
- [Environments](./overview/environments.md)
- [Glossary](./overview/glossary.md)

## Cross-cutting

- [Architecture decisions (ADRs)](./adr/)
- [Project-specific rules and open decisions](./PROJECT-RULES.md)
- [Runbooks](./runbooks/)
- [Release notes](./releases/CHANGELOG.md)

## Which document do I update?

| You changed… | Update |
|---|---|
| Anything in a module | that module's `CHANGELOG.md` (always) |
| Behavior, API, data model or permissions | module `README.md` + a change record in `changes/` |
| A cross-module architecture choice | a new ADR |
| Something ops must do or watch | a runbook |
| A release went out | `releases/CHANGELOG.md` |
