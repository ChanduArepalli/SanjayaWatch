---
name: ship-check
description: Final pre-PR gate — run all Definition of Done checks for web and api, verify the generated API client and migrations, and draft a Conventional Commit message and PR description. Use when a task is finished or the user asks to prepare a PR.
---

# Ship check

1. `apps/web`: `bun run lint && bun run typecheck && bun test`
2. `apps/api`: `uv run ruff check . && uv run ruff format --check . && uv run mypy && uv run pytest`
3. If routes/schemas changed: `bun run generate:api` and confirm `git diff` is committed.
4. If migrations changed: `uv run alembic check`; confirm `downgrade()` exists.
5. `git diff main...HEAD --stat`: flag unrelated changes, debug code, commented-out code, TODOs without issue links, files with banned name suffixes.
6. If the diff touches auth, video, AI, uploads, or admin → run the `security-review` skill.
7. Draft:
   - Conventional Commit subject (`type(scope): summary`, ≤ 72 chars).
   - PR body: What / Why / How tested / Migration notes / Rollback plan / Screenshots (UI).
8. Report pass/fail per step. Do not commit or push unless the user asks.
