# Workspaces module

| | |
|---|---|
| **Status** | in development — API and web UI built |
| **Owner** | @chanduarepalli |
| **Last reviewed** | 2026-12-10 |
| **Current version** | see [CHANGELOG](./CHANGELOG.md) |
| **Depends on** | settings, admin-audit |
| **Used by** | every product module |

## 1. Summary

A workspace is one monitored product. Environments (prod, staging, anything else) are defined per workspace, and a global drop-down switches the whole UI between them.

**Built so far (2026-12-10).** The API is built and tested. Differences from the scope above: delete is permanent (no archive yet), the clone endpoint is not built, and environments are addressed by id in the API.

## 2. Scope

**In scope**
- Create, rename, archive workspaces
- Add, reorder, rename, archive environments at workspace level
- Environment attributes: name, slug, colour, `is_protected`, `is_default`
- Environment switcher in the top bar; selection kept in the URL (`/w/{workspace}/e/{environment}/…`) so links are shareable
- Clone an environment's source mappings as a starting point for a new one (without secrets)

**Out of scope** (and where it lives instead)
- Connection details → connections
- Users and membership → users-roles (deferred)

## 3. Roles & permissions

Authentication is deferred ([ADR-0003](../../adr/0003-defer-authentication.md)): today every action is available to the local operator, resolved through the `get_actor` dependency. Planned once roles exist: admin and editor can change, viewer can read, and protected environments need an explicit grant.

## 4. Key flows

- Create workspace → `prod` and `staging` environments are suggested, not forced.
- Switch environment → every card, log view and explorer re-resolves its sources; a coloured banner marks protected environments.
- Open a link for an environment that lacks a mapping for a source → the card shows "not connected in this environment" with a link to connections.

## 5. Code locations

| Layer | Path |
|---|---|
| Table models | `apps/api/src/sanjayawatch/models/workspaces.py` |
| Schemas | `apps/api/src/sanjayawatch/schemas/workspaces.py` |
| Router | `apps/api/src/sanjayawatch/routers/workspaces.py` |
| Service | `apps/api/src/sanjayawatch/services/workspaces.py` |
| Repository | `apps/api/src/sanjayawatch/repositories/workspaces.py` |
| Jobs | `apps/api/src/sanjayawatch/workers/workspaces.py` |
| Web pages | `apps/web/app/(app)/w/[workspace]/e/[environment]/workspaces/` |
| Web components | `apps/web/components/workspaces/` |
| Tests | `apps/api/tests/workspaces/`, `apps/web/e2e/workspaces.spec.ts` |

## 6. Data model

Every table also has `id` (bigint), `public_id` (UUIDv7), `created_at` and `updated_at`.

| Table | Purpose | Key columns | Personal or sensitive data? |
|---|---|---|---|
| `workspaces` | The product being monitored | `public_id`, `name`, `slug` (unique), `archived_at` | no |
| `environments` | Deployments of the product | `workspace_id`, `name`, `slug` (unique per workspace), `color`, `position`, `is_protected`, `is_default` | no |

## 7. API

| Method | Path | Purpose |
|---|---|---|
| GET / POST | `/api/v1/workspaces` | list / create |
| GET / PATCH / DELETE | `/api/v1/workspaces/{workspace}` | read / update / archive |
| GET / POST | `/api/v1/workspaces/{workspace}/environments` | list / create |
| PATCH / DELETE | `/api/v1/workspaces/{workspace}/environments/{environment}` | update / archive |
| POST | `/api/v1/workspaces/{workspace}/environments/{environment}/clone` | copy source mappings to a new environment |

Errors use RFC 9457 Problem Details with codes prefixed `workspaces.` (for example `workspaces.not_found`).

## 8. Background jobs, events & realtime

None.

## 9. Configuration

Names only. Never put values here.

None.

## 10. Security & privacy

- Archiving is a soft delete; connections and secrets of an archived environment are disabled immediately.
- Audit events: workspace and environment create / update / archive.

## 11. Observability

To be defined when the module is built: key metrics, log events and alert → runbook links.

## 12. Testing

To be written with the module. How to run: `uv run pytest tests/workspaces` · `bunx playwright test e2e/workspaces.spec.ts`

## 13. Known limitations & tech debt

- One organisation per install; no cross-workspace dashboards in the first version.

## 14. Roadmap

- Workspace templates
- Environment groups (regions)
- Per-environment access once roles exist

## 15. Related

- [Product overview](../../overview/product.md) · [Architecture](../../overview/architecture.md)
- ADRs: [0002](../../adr/0002-core-architecture-decisions.md), [0003](../../adr/0003-defer-authentication.md)
- Change records: [changes/](./changes/)
