# Admin Audit module

| | |
|---|---|
| **Status** | planned |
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

Enforced in `apps/api/src/sanjayawatch/routers/admin-audit.py` through `Depends(...)`, with role **and** ownership checks.

## 4. Key flows

```mermaid
sequenceDiagram
  actor U as User
  participant W as Web
  participant A as API
  participant DB as Postgres
  U->>W: action
  W->>A: POST /api/v1/admin-audit
  A->>DB: insert
  A-->>W: 201 {Thing}Read
```

## 5. Code locations

| Layer | Path |
|---|---|
| Table models | `apps/api/src/sanjayawatch/models/admin-audit.py` |
| Schemas | `apps/api/src/sanjayawatch/schemas/admin-audit.py` |
| Router | `apps/api/src/sanjayawatch/routers/admin-audit.py` |
| Service | `apps/api/src/sanjayawatch/services/admin-audit.py` |
| Repository | `apps/api/src/sanjayawatch/repositories/admin-audit.py` |
| Jobs | `apps/api/src/sanjayawatch/workers/admin-audit.py` |
| Web pages | `apps/web/app/(app)/admin-audit/` |
| Web components | `apps/web/components/admin-audit/` |
| Queries | `apps/web/lib/queries/admin-audit.ts` |
| Tests | `apps/api/tests/admin-audit/`, `apps/web/e2e/admin-audit.spec.ts` |

## 6. Data model

| Table | Purpose | Key columns | PII? |
|---|---|---|---|
| `admin-audits` | … | `id` bigint, `public_id` uuidv7, `created_at`, `updated_at` | no |

```mermaid
erDiagram
  USERS ||--o{ THINGS : owns
```

Retention: …  ·  Soft delete: yes / no

## 7. API

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/v1/admin-audit` | role X | list (cursor pagination) |
| POST | `/api/v1/admin-audit` | role X | create (`Idempotency-Key`) |

Errors use RFC 9457 Problem Details. Module error codes:

| `code` | HTTP | Meaning |
|---|---|---|
| `admin-audit.not_found` | 404 | … |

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
- How to run: `uv run pytest tests/admin-audit` · `bunx playwright test e2e/admin-audit.spec.ts`

## 13. Known limitations & tech debt

- …

## 14. Roadmap

- …

## 15. Related

- ADRs: …
- Change records: [changes/](./changes/)
- Runbooks: …
