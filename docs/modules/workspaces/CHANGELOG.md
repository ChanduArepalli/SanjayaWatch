# Workspaces — Changelog

All notable changes to this module. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
Newest first. One line per merged PR, linking the PR and, when one exists, the change record.

Sections: **Added** · **Changed** · **Deprecated** · **Removed** · **Fixed** · **Security**

## [Unreleased]

### Added
- Display settings (date format, time format, timezone, number region) and a default editor row limit, set per workspace and overridable per environment; environment overrides workspace, which overrides built-in defaults.
- Per-workspace theme colour (`theme_color`, oklch): one accent drives the whole UI; text on it is kept readable automatically. Presets plus a custom picker.
- Web UI: first-run workspace setup, environment switcher in the top bar (the environment is in every URL), add environment.
- Workspaces and environments API: create, list, rename, delete; first environment becomes the default; protected flag and oklch colour.

## [0.1.0] — 2026-12-10

### Added
- Module created.
