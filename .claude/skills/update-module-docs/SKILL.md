---
name: update-module-docs
description: Update docs/modules/<module>/ after any code change — CHANGELOG line always, README when behavior/API/data/permissions change, and a CR change record for risky or user-visible changes. Use at the end of every task that touches a module, or when asked to document a change or create docs for a module.
---

# Update module docs

1. **Find the modules touched**: map changed paths (`git diff main...HEAD --name-only`) to modules using `docs/README.md` and the "Code locations" table in each module README. If a module has no docs folder, run `scripts/new_module_docs.sh <module>` and add a row to `docs/README.md`.
2. **CHANGELOG.md (always)**: add one line under `## [Unreleased]` in the right section (Added / Changed / Deprecated / Removed / Fixed / Security). Write it for a reader who didn't see the PR. Link the PR number, and the CR when one exists.
3. **Change record (when required)**: required for API, DB schema, permission, user-visible behavior, security or data changes, or anything with medium/high risk.
   - Next ID = highest existing `CR-<module>-NNN` in `changes/` + 1 (start at 001).
   - Copy `docs/modules/_template/changes/CR-template.md` to `changes/<YYYY-MM-DD>-CR-<module>-<NNN>-<short-title>.md`.
   - Fill every section; write "none" rather than deleting a section. The rollback section must be concrete.
4. **README.md (when behavior changed)**: update only the affected sections (roles, flows, data model, API, jobs, config, security, limitations). Keep it describing the module **as it is now**: history goes in the CHANGELOG and change records, not the README. Update `Last reviewed`.
5. **Cross-cutting**: if an architecture choice was made, add an ADR in `docs/adr/`. If ops must act or watch something, add or update a runbook.
6. **Never** put secret values, real user data or signed URLs in docs. Config lists env var names only.
7. Report which doc files were changed.
