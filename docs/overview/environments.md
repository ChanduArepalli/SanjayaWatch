# Environments

This page is about where **SanjayaWatch itself** runs — not the environments users define inside a
workspace. Every environment runs the same Docker images on infrastructure we run (standards 6.14).
How to run the stack: `docs/runbooks/docker.md`.

| Env | URL | Branch / trigger | Database | Notes |
|---|---|---|---|---|
| local | API http://127.0.0.1:5800 · web http://127.0.0.1:5300 | — | docker compose | `infra/compose.dev.yaml` adds tool ports |
| staging | not set up yet | merge to `main` | — | |
| production | not set up yet | tagged release | — | |

## Deploy flow

1. CI green on `main`.
2. Migrations run as a separate step (backup first).
3. Roll out the new image; keep the previous image for rollback.

Secrets: `.env` on the host for now (names listed in `.env.example`, never values). There is no
authentication yet, so every environment must keep the ports on localhost or behind a VPN.
