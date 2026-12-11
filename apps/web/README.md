# SanjayaWatch web

Next.js 16 (App Router) + TypeScript strict, Bun only. Rules: `docs/standards/02-frontend-web.md` and
`docs/design/DESIGN.md`.

```bash
bun install
bun run generate:api        # regenerate lib/api/schema.d.ts from the API
bun run lint && bun run typecheck && bun test
API_URL=http://127.0.0.1:5800 bun run dev
```

## What's here

| Screen | Path |
|---|---|
| Workspaces (first-run setup) | `/` |
| Connections for the selected environment | `/w/{workspace}/e/{environment}/connections` |
| SQL explorer — run, chart, refresh timer, save | `/w/{workspace}/e/{environment}/questions/new` |
| Saved queries | `/w/{workspace}/e/{environment}/questions` |
| Dashboards with live cards | `/w/{workspace}/e/{environment}/dashboards/{dashboard}` |

The environment is in every URL, so the top-bar switcher re-points every chart at that
environment's databases and a shared link opens the same view.

## How live refresh works

A saved query has a refresh interval (5 s to 1 h, or off). Each dashboard card runs its query through
`useQuestionRun`, which re-runs it on that interval **only while the tab is visible**. The ring in the
card header counts down to the next run. "Pause live" stops every card on the dashboard; "Refresh all"
runs them now. A failed refresh keeps the last good result on screen and says so.

## Layout

| Path | Holds |
|---|---|
| `lib/api/endpoints.ts` | every API path (no URLs anywhere else) |
| `lib/api/fetcher.ts` | the one fetch wrapper; RFC 9457 errors become `ApiError` |
| `app/api/proxy/[...path]` | same-origin proxy to the API (`API_URL`) |
| `lib/queries/` | TanStack Query hooks |
| `lib/charts/shape.ts` | query result → chart series (tested; independent of the drawing code) |
| `lib/dashboards/layout.ts` | 12-column card flow: move, resize, place (tested) |
| `components/charts/` | line, area, bar, donut, number — SVG, hover tooltips, keyboard arrows |
| `components/results/result-table.tsx` | sortable table (TanStack Table); every chart has this view |
| `app/chart-tokens.css` | categorical chart colours, fixed order, light and dark (validated for colour-blind separation) |
| `lib/i18n/en.ts` | user-facing text |

## Temporary exception

`components/ui/*`, `components/charts/*` and the inline icons are hand-written because the shadcn,
TuffUI, Bklit and useAnimations registries were not reachable when this was built. See
`docs/PROJECT-RULES.md`. `lib/charts/shape.ts` and the query hooks stay when the drawing code is
swapped for Bklit.
