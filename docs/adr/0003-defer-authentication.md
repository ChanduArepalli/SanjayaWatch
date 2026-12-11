# 0003. Defer authentication, users and roles

- **Status**: accepted
- **Date**: 2026-12-10
- **Deciders**: @chanduarepalli
- **Modules affected**: auth, users-roles, admin-audit, all routers

## Context

The standards make Auth a core module. The owner decided it is not needed in the current phase.
SanjayaWatch will hold credentials for production databases and servers, so an unauthenticated
instance must not be reachable by anyone but its operator.

## Decision

Ship the first phases without login. Compensating rules (also in `docs/PROJECT-RULES.md`):

- API and web ports are bound to `127.0.0.1`; exposure is the operator's reverse proxy or VPN.
- All workspace data carries `workspace_id`; routers take a single `get_actor` dependency that returns
  a fixed local operator today and a real user later.
- The audit log is written from the first feature.
- The README and `SECURITY.md` state the limitation.

## Consequences

Faster path to a usable tool. Adding auth later means implementing `get_actor`, the auth and
users-roles modules (PASETO v4, Argon2id, MFA) and per-environment permissions — without reshaping
tables. Until then the project is not suitable for shared or internet-facing installs.
