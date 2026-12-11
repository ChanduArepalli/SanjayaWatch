# 0001. Use the standard stack and pin versions

- **Status**: accepted
- **Date**: 2026-12-10
- **Deciders**: @chanduarepalli
- **Modules affected**: all

## Context

SanjayaWatch follows the company engineering standards. Versions must be pinned at project start.

## Options considered

1. PostgreSQL 19 (released 19 Nov 2026): newest, but no confirmed pgvector release for 19 was found
   on 2026-12-10, and the standards require every needed extension to support it.
2. PostgreSQL 18: mature, extensions available.

## Decision

| Layer | Pinned | Note |
|---|---|---|
| Python | 3.14 | `apps/api/.python-version`; exact packages in `uv.lock` |
| FastAPI | 0.166.x | resolved by uv on 2026-12-10 |
| Next.js | 16 | 16.5 was current on 2026-12-10 |
| Bun | 1.4 | `packageManager` in the root `package.json`; confirm the patch with `bun --version` when the web app is generated |
| PostgreSQL | 18 | revisit 19 once pgvector supports it |
| Redis | 7 | see the licence question in `docs/PROJECT-RULES.md` |
| Licence | Apache-2.0 | |

Deployment: self-hosted, one organisation per install, Docker Compose only.
Optional modules on: realtime, AI. Off: media, payments, search, GPU, mobile.

## Consequences

Upgrades happen on scheduled branches. `projects/sanjayawatch/project.yaml` in the standards repo and
this ADR are updated together.
