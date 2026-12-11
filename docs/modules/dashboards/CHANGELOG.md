# Dashboards — Changelog

All notable changes to this module. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
Newest first. One line per merged PR, linking the PR and, when one exists, the change record.

Sections: **Added** · **Changed** · **Deprecated** · **Removed** · **Fixed** · **Security**

## [Unreleased]

### Added
- Export / import for saved queries and dashboards (`sanjayawatch/v1` bundle): the bundle carries queries, visualisations, layout and source *names* — never connections, credentials or environment mappings. Import matches source names in the target workspace (creating missing ones without a connection) and can omit queries for a layout-only share.
- Custom table columns: stack 2–4 result columns into one table column (shown on separate lines), saved on the question.
- Saved-queries list shows the tables each query reads as badges, and a duplicate action.
- Editor SELECT * uses the workspace/environment default row limit.
- SQL variables: `{{name}}` placeholders (text/number/date, default, required) and `[[ optional ]]` clauses; values are bound as parameters, never written into the SQL.
- Shared result cache: a question's result is cached (Redis, or in-memory per process) for its refresh interval, so many viewers of a live dashboard cost the database one query per interval; `fresh` skips it. Runs report `cached`.
- Dashboard-level filters and a dashboard-wide refresh override; heading and link cards; duplicate a page with its cards.
- Web UI: SQL explorer with live preview and refresh timer, saved queries, dashboards with live cards (line, area, bar, donut, number, table), pause/refresh-all, drag to reorder, resize from the card menu.
- Saved questions (SQL + visualisation + `refresh_seconds`) and `POST …/questions/{id}/run` per environment.
- Dashboards with pages and cards on a 12-column grid; per-card visualisation override; bulk layout save.

## [0.1.0] — 2026-12-10

### Added
- Module created.
