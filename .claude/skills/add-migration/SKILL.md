---
name: add-migration
description: Create a safe, reversible Alembic migration for a SQLModel schema change, following expand/contract and the backup rule. Use for any table, column, index, or constraint change, or a data backfill.
---

# Add a database migration

1. **Classify the change**:
   - *Expand* (safe): new table, new nullable column, new index (concurrently).
   - *Contract* (risky): drop/rename column, add NOT NULL, tighten constraint. Must ship in a **later release** than the code that stops using the old shape.
   - If the task mixes both, split into separate migrations and tell the user which release each belongs to.
2. **Backup**: if the target is any shared/staging/production DB, run the `pg_dump` command from CLAUDE.md and confirm the file exists and is non-empty. Skip for ephemeral test DBs and say so.
3. **Model**: update the SQLModel table model (singular PascalCase, plural snake_case `__tablename__`, `created_at`/`updated_at` timestamptz, FK indexes).
4. **Generate**: `uv run alembic revision --autogenerate -m "<imperative description>"`. Read the generated file line by line — autogenerate misses things (enum changes, server defaults, pgvector indexes).
5. **Hand-fix**:
   - Large-table indexes: `op.create_index(..., postgresql_concurrently=True)` inside `with op.get_context().autocommit_block():`.
   - Backfills: batched updates, not one giant `UPDATE`.
   - pgvector: HNSW index with the correct ops class.
6. **downgrade()** must restore the previous schema. Write it; don't leave `pass`.
7. **Verify** on a fresh test DB: `upgrade head` → `downgrade -1` → `upgrade head`. Then `uv run alembic check` shows no drift.
8. Report: migration file, expand or contract, backup taken (or why not), and any follow-up contract migration needed.
