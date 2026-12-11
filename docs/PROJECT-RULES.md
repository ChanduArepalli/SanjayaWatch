# SanjayaWatch — project-specific rules

Rules that apply only to this project (loaded by CLAUDE.md). Keep it short.

## Overrides of the global standards

| Rule | Override | Reason |
|---|---|---|
| Core module **Auth** ships in every project (01-tech-stack) | **Deferred.** No login, users or roles in the current phase. | Owner decision, 2026-12-10. See [ADR-0003](adr/0003-defer-authentication.md). |
| Authorization tests on every protected route (6.5) | Not applicable until auth lands. | Same as above. |
| Web UI kit: TuffUI + shadcn/ui, Bklit charts, IconMCP / useAnimations icons (02-frontend-web §2.1) | **Temporary:** hand-written components in `apps/web/components/ui`, SVG charts in `apps/web/components/charts`, inline outline icons. Sonner, TanStack Table/Query, dayjs, zod as specified. | The shadcn, TuffUI, Bklit and useAnimations registries were blocked from the build environment on 2026-12-10. Swap each piece once reachable; chart data shaping (`lib/charts/shape.ts`) and the query hooks stay. |

## Rules while there is no authentication

- The API and web ports stay bound to `127.0.0.1`. Never publish them on `0.0.0.0` or add a public
  reverse-proxy config to this repo before the auth module exists.
- Every table that belongs to a workspace carries `workspace_id` from day one, and every query filters
  on it, so roles and ownership checks can be added without a data migration.
- Write the audit log anyway (actor = `system` / `local-operator`), so history exists when users arrive.

## Project rules

- **Open source (Apache-2.0).** No GPL / AGPL / SSPL code or dependencies in shipped images. Check the
  licence at the source before adding anything; record it in the PR.
- **Secrets are write-only.** Connection passwords, SSH keys and tokens are encrypted at rest
  ([ADR-0002](adr/0002-core-architecture-decisions.md)), never returned by the API, never logged and
  never included in an export.
- **Monitored systems are read-only — two independent layers.** (1) Every query runs inside a
  PostgreSQL read-only transaction (`default_transaction_read_only` on the session and a
  `readonly=True` transaction per run), so the database itself refuses writes, DDL and
  data-modifying CTEs. (2) Before a connection is even opened, a guard
  (`services/read_only.py`) rejects any statement that is not a single read: it must start with
  SELECT / WITH / TABLE / VALUES / SHOW / EXPLAIN, and no write or administrative keyword may
  appear anywhere (which also blocks `SELECT … INTO` and `WITH … (DELETE …)`), after comments and
  quoted literals are stripped. A rejected write is written to the query audit. SSH runs fixed
  command templates only — never free-form shell.
- **User SQL / PromQL is data.** Parameters are bound, never interpolated into query text.

## Open decisions (need the owner)

| Topic | Question | Options |
|---|---|---|
| SSH client library | The usual Python SSH libraries are not MIT / Apache / BSD (AsyncSSH: EPL-2.0; Paramiko: LGPL — confirm at source). | Grant a documented exception · or run the OpenSSH client (BSD) from the worker container. |
| Redis licence | Redis 7.4+ is no longer BSD-licensed. For an Apache-2.0 project shipping a compose file, Valkey (BSD, wire-compatible) avoids questions from enterprise adopters. | Stay on `redis:7` (current, per standards) · or switch the image to Valkey and record a standards override. |
| Log storage at scale | Ingested logs start in partitioned PostgreSQL tables. | Keep PostgreSQL only · or add an optional ClickHouse backend later (new ADR). |
| Theme | Design tokens are still the standards template defaults. | Supply a brand palette in `projects/sanjayawatch/project.yaml`. |

## Pending design changes

Proposals waiting to be added to the engineering-standards registry.
