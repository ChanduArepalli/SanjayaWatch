# Metabase as the product reference

**Last reviewed:** 2026-12-11 · **Reference:** https://github.com/metabase/metabase and https://www.metabase.com/docs/latest/

SanjayaWatch follows Metabase for *how* querying and dashboards should behave. It does not copy
Metabase code.

> **Licence rule.** Metabase's open-source edition is AGPL, and its commercial editions use the
> Metabase Commercial Software License. SanjayaWatch is Apache-2.0. Read Metabase's docs and use the
> product for reference only: no source files, snippets, SQL templates, icons, images or translations
> copied into this repo. Re-implement behaviour from the docs in our own code. Reviewers reject a PR
> that contains Metabase code.

## Where we stand against Metabase

| Metabase concept | What it does there | SanjayaWatch today | Adopt? |
|---|---|---|---|
| Native (SQL) questions | SQL editor, saved as a question | **Built** — SQL explorer, saved queries | — |
| SQL variables `{{name}}` | Placeholders that become filter widgets; text, number, date; default values | **Done (API)** — editor value widgets pending | — |
| Optional clauses `[[ … ]]` | A clause is dropped when its variable has no value | **Done (API)** | — |
| Dashboard filters | One filter wired to the matching variable on each card; shown only when connected on the current tab | Missing | **Yes — next** |
| Visualisations | Line, area, bar, pie, number, table, many more | **Built** — line, area, bar, donut, number, table | Later: combo, scatter, funnel, gauge, progress, map |
| Tabs | Tabs, duplicate a tab, move cards between tabs | **Built** — pages. Missing: duplicate, move between pages | Yes — small |
| Card types | Question, text (Markdown with variables), heading, link, iframe | Question, plain text | Heading + link: yes. Iframe: no (security) |
| Layout | Snap-to-grid, drag to move, drag corner to resize, neighbours shift | Drag to move, resize from menu, reflow | Yes — drag-corner resize |
| Auto-refresh | Dashboard-level: 1, 5, 10, 15, 30, 60 minutes | **Built, finer** — per query, 5 s to 1 h, pause, countdown | Add a dashboard-level override |
| Fullscreen / TV | Fullscreen, night theme, URL options `#fullscreen&refresh=60&theme=night` | Missing | **Yes — small, high value for wall screens** |
| Result caching | Shared result cache per refresh interval | **Done** — Redis or in-memory, shared by all viewers | — |
| Version history | Last 15 versions of dashboards and questions | Specified, not built | Yes |
| Collections | Folders with permissions | Specified, not built | Yes, after auth |
| Query builder (no SQL) | Point-and-click questions | Not planned | Later — large |
| Models, metrics | Curated datasets, canonical metrics | Not planned | Later |
| Alerts | Alert when a question's result crosses a condition | Specified (alerting) | Yes — phase 4 |
| Subscriptions | Scheduled dashboard delivery by email, Slack, webhook | Not specified | Yes — add to alerting |
| Serialization / Git sync | Export content, sync with Git | **Export / import done**; Git sync later | — |
| Permissions, sandboxing | Granular data and collection access | Auth deferred | After auth |
| Embedding | Embed charts and dashboards in other apps | Not planned | Later |
| Metabot (AI) | Answers questions, writes queries | Specified (ai-assist) | Yes — phase 6 |
| Click behaviour / drill-through | Click a mark to filter or open a detail | Specified, later | Later |

| SQL snippets (`{{snippet: name}}`) | Reusable SQL fragments, edit once | Planned (task) | **Yes — next** |
| Collections (folders) | Organise saved questions in folders | Planned (task) | **Yes — next** |
| Display settings (date/time/timezone/number) | Localisation per instance | **Done, finer** — per workspace and per environment | — |
| Custom stacked table columns | Not in Metabase | **Done** — our addition | — |

## Where SanjayaWatch deliberately differs

- **Environments.** Metabase has no prod/staging switch; one question points at one database. We
  resolve named sources per environment, so one dashboard serves every environment.
- **Refresh granularity.** Monitoring needs seconds, not minutes, so each query carries its own
  interval (5 s and up), and refresh pauses in hidden tabs.
- **Read-only by construction.** Every query runs in a read-only transaction with a timeout and a row
  cap, whatever the database user's grants.
- **Logs, metrics, uptime, security.** Monitoring sources Metabase doesn't cover.

## Recommended build order

1. SQL variables (`{{name}}`, types, defaults, `[[ ]]` optional clauses), bound as parameters, never
   interpolated into the SQL text.
2. Dashboard filters wired to card variables, with values in the URL.
3. Result caching in Redis: TTL per query, shared by every viewer.
4. Fullscreen / TV mode, URL options and a dashboard-level refresh override.
5. Heading and link cards, duplicate card and page, drag-corner resize.
6. Version history, then export / import.
