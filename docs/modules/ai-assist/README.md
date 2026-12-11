# AI Assist module

| | |
|---|---|
| **Status** | planned |
| **Owner** | @chanduarepalli |
| **Last reviewed** | 2026-12-10 |
| **Current version** | see [CHANGELOG](./CHANGELOG.md) |
| **Depends on** | connections (schema metadata), dashboards, metrics |
| **Used by** | dashboards, alerting, security-monitoring |

## 1. Summary

Optional helper that drafts SQL or PromQL from a plain-language question, explains queries and summarises anomalies and alerts. It is off by default and never runs anything by itself.

## 2. Scope

**In scope**
- Natural language → SQL draft using table and column metadata of the selected source
- Natural language → PromQL draft using metric and label names
- Explain this query; suggest a visualisation
- Summaries: "what changed" on a card, digest of firing alerts and open security events
- Provider and model chosen in settings; bring your own API key; self-hosted model endpoints supported through the same layer

**Out of scope** (and where it lives instead)
- Automatic actions on monitored systems → never
- Sending result rows to a provider → off unless explicitly enabled per workspace

## 3. Roles & permissions

Authentication is deferred ([ADR-0003](../../adr/0003-defer-authentication.md)): today every action is available to the local operator, resolved through the `get_actor` dependency. Planned once roles exist: admin and editor can change, viewer can read, and protected environments need an explicit grant.

## 4. Key flows

- Ask → server builds the prompt from schema metadata only → model returns structured output (query + explanation) → validated → shown as an editable draft → the person runs it through the normal query runner.
- On protected environments the draft is never auto-run, and the confirmation step still applies.

## 5. Code locations

| Layer | Path |
|---|---|
| Table models | `apps/api/src/sanjayawatch/models/ai_assist.py` |
| Schemas | `apps/api/src/sanjayawatch/schemas/ai_assist.py` |
| Router | `apps/api/src/sanjayawatch/routers/ai_assist.py` |
| Service | `apps/api/src/sanjayawatch/services/ai_assist.py` |
| Repository | `apps/api/src/sanjayawatch/repositories/ai_assist.py` |
| Jobs | `apps/api/src/sanjayawatch/workers/ai_assist.py` |
| Web pages | `apps/web/app/(app)/w/[workspace]/e/[environment]/ai-assist/` |
| Web components | `apps/web/components/ai-assist/` |
| Tests | `apps/api/tests/ai_assist/`, `apps/web/e2e/ai-assist.spec.ts` |

## 6. Data model

Every table also has `id` (bigint), `public_id` (UUIDv7), `created_at` and `updated_at`.

| Table | Purpose | Key columns | Personal or sensitive data? |
|---|---|---|---|
| `ai_requests` | Usage log | `workspace_id`, `feature`, `model`, `prompt_version`, `input_tokens`, `output_tokens`, `latency_ms`, `status` | no (prompts stored only if enabled) |

## 7. API

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/v1/workspaces/{workspace}/environments/{environment}/ai/draft-query` | question → SQL or PromQL draft |
| POST | `/api/v1/workspaces/{workspace}/ai/explain-query` | explain a query |
| POST | `/api/v1/workspaces/{workspace}/environments/{environment}/ai/summarise` | summarise a card, alerts or events |
| GET | `/api/v1/workspaces/{workspace}/ai/usage` | token usage against budget |

Errors use RFC 9457 Problem Details with codes prefixed `ai_assist.` (for example `ai_assist.not_found`).

## 8. Background jobs, events & realtime

None.

## 9. Configuration

Names only. Never put values here.

| Env var | Purpose |
|---|---|
| `SANJAYAWATCH_AI_ENABLED` | Master switch (default off) |
| `SANJAYAWATCH_AI_PROVIDER / _MODEL / _API_KEY` | Provider settings; model id is never hardcoded |
| `SANJAYAWATCH_AI_MONTHLY_TOKEN_BUDGET` | Budget per workspace |

## 10. Security & privacy

- One `services/ai/` layer: timeouts, retries, fallback model, per-call logging of tokens, latency and cost.
- Schema metadata only by default; values are redacted from any included samples.
- Generated queries are untrusted: they pass the same read-only guard, limits and audit as hand-written ones.
- Retrieved text (log lines, alert labels) is treated as data to resist prompt injection.
- Prompts are versioned files; evals run in CI on prompt or model changes.

## 11. Observability

To be defined when the module is built: key metrics, log events and alert → runbook links.

## 12. Testing

To be written with the module. How to run: `uv run pytest tests/ai_assist` · `bunx playwright test e2e/ai-assist.spec.ts`

## 13. Known limitations & tech debt

- Quality depends on the chosen model and on meaningful table and column names.

## 14. Roadmap

- Schema notes and a glossary to improve drafts
- Root-cause suggestions across logs and metrics
- Chat over a dashboard

## 15. Related

- [Product overview](../../overview/product.md) · [Architecture](../../overview/architecture.md)
- ADRs: [0002](../../adr/0002-core-architecture-decisions.md), [0003](../../adr/0003-defer-authentication.md)
- Change records: [changes/](./changes/)
