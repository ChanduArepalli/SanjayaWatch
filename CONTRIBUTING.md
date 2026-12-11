# Contributing to SanjayaWatch

Thank you for helping. A few rules keep the project healthy.

- **Discuss first.** Open an issue before a large change so we can agree on the approach.
- **Follow the standards** in `docs/standards/` (stack, API rules, banned dependencies, docs system).
- **Small pull requests** (under ~400 changed lines), one topic each, with tests and a line in the
  module's `docs/modules/<module>/CHANGELOG.md`.
- **Conventional Commits** with the module as scope: `feat(dashboards): add stat card`.
- **Checks must pass:** `uv run ruff check . && uv run ruff format --check . && uv run mypy && uv run pytest`
  in `apps/api`; `bun run lint && bun run typecheck && bun test` in `apps/web`.
- **Dependencies:** permissive licences only (MIT / Apache-2.0 / BSD), pinned, with a one-line reason
  in the PR.
- **Sign your work.** Add `Signed-off-by` to each commit (`git commit -s`) to certify the
  [Developer Certificate of Origin](https://developercertificate.org/).
- **Never commit secrets** or real connection details, including in tests and screenshots.

By contributing you agree that your contributions are licensed under Apache-2.0.
