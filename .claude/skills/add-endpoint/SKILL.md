---
name: add-endpoint
description: Add or change a FastAPI endpoint in apps/api end to end — schema, repository, service, router, auth guard, tests, regenerated web client. Use for any new route or route change.
---

# Add an API endpoint

1. **Read first**: the domain's existing router, service, repository, and tests. Copy their patterns.
2. **Schemas** (`schemas/<domain>.py`): `<Thing>Create`, `<Thing>Read`, `<Thing>Update`. Expose `public_id` (UUIDv7), never the internal bigint `id`.
3. **Repository** (`repositories/<domain>.py`): typed async queries only. Use `selectinload`/joins to avoid N+1. Filter by ownership in the query where relevant.
4. **Service** (`services/<domain>.py`): business rules, transactions, domain errors (raise typed exceptions mapped to Problem Details).
5. **Router** (`routers/<domain>.py`):
   - Path under `/api/v1/<domain>`.
   - `response_model`, `summary`, `tags`, documented error `responses`.
   - Auth via `Depends(require_role(...))` **and** an ownership check.
   - Rate limit if it is auth, AI, upload, or signed-URL related.
   - `Idempotency-Key` support if it creates bookings, enrolments, or payments.
   - Handler stays thin: parse → call service → return.
6. **Audit**: admin actions, role changes, recording access, exports → write an `audit_events` row in the service.
7. **Tests** (`tests/<domain>/test_<feature>.py`): happy path, validation error (422 Problem Details), allowed role, disallowed role (403), unauthenticated (401), another user's resource (404 — don't leak existence).
8. **Client**: `bun run generate:api` in `apps/web`; add the endpoint to the central constants module; call it via the authenticated fetch wrapper.
9. Run the Definition of Done checks from CLAUDE.md and report results.
