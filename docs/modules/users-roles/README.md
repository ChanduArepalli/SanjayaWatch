# Users Roles module

| | |
|---|---|
| **Status** | deferred (ADR-0003) |
| **Owner** | @chanduarepalli |
| **Last reviewed** | 2026-12-10 |
| **Current version** | see [CHANGELOG](./CHANGELOG.md) |
| **Depends on** | auth, users-roles, … |
| **Used by** | … |

## 1. Summary

Two or three sentences: what this module does and for whom.

## 2. Scope

**In scope**
- …

**Out of scope** (and where it lives instead)
- …

## 3. Roles & permissions

| Action | Admin | Staff / Mentor | User / Learner | Public |
|---|:-:|:-:|:-:|:-:|
| View list | ✅ | own only | own only | ❌ |
| Create | ✅ | ✅ | ❌ | ❌ |
| Update | ✅ | own only | ❌ | ❌ |
| Delete | ✅ | ❌ | ❌ | ❌ |

Enforced in `apps/api/src/sanjayawatch/routers/users-roles.py` through `Depends(...)`, with role **and** ownership checks.

## 4. Key flows

```mermaid
sequenceDiagram
  actor U as User
  participant W as Web
  participant A as API
  participant DB as Postgres
  U->>W: action
  W->>A: POST /api/v1/users-roles
  A->>DB: insert
  A-->>W: 201 {Thing}Read
```

## 5. Code locations

| Layer | Path |
|---|---|
| Table models | `apps/api/src/sanjayawatch/models/users-roles.py` |
| Schemas | `apps/api/src/sanjayawatch/schemas/users-roles.py` |
| Router | `apps/api/src/sanjayawatch/routers/users-roles.py` |
| Service | `apps/api/src/sanjayawatch/services/users-roles.py` |
| Repository | `apps/api/src/sanjayawatch/repositories/users-roles.py` |
| Jobs | `apps/api/src/sanjayawatch/workers/users-roles.py` |
| Web pages | `apps/web/app/(app)/users-roles/` |
| Web components | `apps/web/components/users-roles/` |
| Queries | `apps/web/lib/queries/users-roles.ts` |
| Tests | `apps/api/tests/users-roles/`, `apps/web/e2e/users-roles.spec.ts` |

## 6. Data model

| Table | Purpose | Key columns | PII? |
|---|---|---|---|
| `users-roless` | … | `id` bigint, `public_id` uuidv7, `created_at`, `updated_at` | no |

```mermaid
erDiagram
  USERS ||--o{ THINGS : owns
```

Retention: …  ·  Soft delete: yes / no

## 7. API

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/v1/users-roles` | role X | list (cursor pagination) |
| POST | `/api/v1/users-roles` | role X | create (`Idempotency-Key`) |

Errors use RFC 9457 Problem Details. Module error codes:

| `code` | HTTP | Meaning |
|---|---|---|
| `users-roles.not_found` | 404 | … |

## 8. Background jobs, events & realtime

| Name | Trigger | What it does | Retries |
|---|---|---|---|
| … | … | … | … |

## 9. Configuration

Names only. Never put values here.

| Env var | Purpose | Default |
|---|---|---|
| `{MODULE}_…` | … | … |

Feature flags: …

## 10. Security & privacy

- Personal data handled: …
- Audit events written: …
- Rate limits: …
- Threats considered: …

## 11. Observability

- Key metrics / SLOs: …
- Log events: …
- Alerts → runbook: [docs/runbooks/…](../../runbooks/)

## 12. Testing

- Critical cases covered: …
- How to run: `uv run pytest tests/users-roles` · `bunx playwright test e2e/users-roles.spec.ts`

## 13. Known limitations & tech debt

- …

## 14. Roadmap

- …

## 15. Related

- ADRs: …
- Change records: [changes/](./changes/)
- Runbooks: …
