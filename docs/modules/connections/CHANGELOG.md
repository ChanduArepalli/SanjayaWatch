# Connections — Changelog

All notable changes to this module. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
Newest first. One line per merged PR, linking the PR and, when one exists, the change record.

Sections: **Added** · **Changed** · **Deprecated** · **Removed** · **Fixed** · **Security**

## [Unreleased]

### Added
- Read-only is now enforced twice: the existing read-only transaction, plus a statement guard (`services/read_only.py`) that rejects any non-read before a connection opens. Rejected writes are audited as `connections.write_rejected`.
- Ad-hoc queries accept `{{variables}}` and values, bound as parameters.
- Schema browser (web) shows columns and datatypes under an expandable Columns group, with a SELECT * shortcut per table.
- Web UI: connections page per environment — add database, test, make primary; passwords write-only.
- Sources and per-environment PostgreSQL connections, with one primary database per environment.
- Passwords encrypted at rest (AES-256-GCM envelope, `core/crypto.py`); never returned by the API.
- Query runner: read-only transaction, statement timeout, row cap, one statement per call; `query_runs` audit row for every run.
- Test-connection, schema browser and ad-hoc query endpoints.

## [0.1.0] — 2026-12-10

### Added
- Module created.
