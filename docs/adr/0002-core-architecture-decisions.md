# 0002. Resolve named sources per environment; encrypt secrets; store logs in PostgreSQL first

- **Status**: proposed
- **Date**: 2026-12-10
- **Deciders**: @chanduarepalli
- **Modules affected**: workspaces, connections, dashboards, alerting, log-streams, metrics

## Context

Users want one workspace with an environment switcher, several databases per environment with a
primary, and dashboards that can be exported with queries but without configuration.

## Decision

1. **Named sources.** Dashboards, alerts and log views reference a workspace-level `Source` by name.
   Each environment holds one `Connection` per source. The selected environment decides which
   connection a query uses. One database connection per environment is flagged `is_primary`
   (enforced by a partial unique index).
2. **One query runner.** All queries pass through a single service that resolves the source, opens a
   read-only session, applies a statement timeout and row cap, binds parameters, records a
   `query_runs` row and caches the result in Redis.
3. **Envelope encryption for secrets.** Each secret is encrypted with AES-256-GCM using a data key;
   data keys are wrapped by a master key supplied through the environment. The interface allows Vault
   or a cloud KMS later. Secrets are never returned by the API and are excluded from exports.
4. **Export format.** A versioned JSON bundle (`sanjayawatch.dashboard/v1`) containing layout,
   visualisation settings, source names and — in "full" mode — queries. Never connections or secrets.
5. **Metrics are not stored.** Prometheus is queried live through a server-side proxy.
6. **Logs.** Live tail streams through Redis without storage. Optional ingestion writes parsed lines to
   time-partitioned PostgreSQL tables with a retention job.

## Options considered

- Per-environment copies of dashboards: simple, but dashboards drift and exports leak structure.
- A dedicated log store (ClickHouse, Loki) from day one: better at scale, but a heavier install for a
  first version. Left open in `docs/PROJECT-RULES.md`.

## Consequences

Importing a bundle needs a mapping step when source names differ. Losing the master key makes stored
secrets unrecoverable — the runbook must cover key backup and rotation. PostgreSQL log ingestion needs
volume limits until another backend exists.
