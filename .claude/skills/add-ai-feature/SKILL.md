---
name: add-ai-feature
description: Add or change an AI-powered feature (session feedback, recommendations, semantic search, RAG, AI patient) through the services/ai layer with versioned prompts, structured outputs, evals, PII redaction, and cost limits.
---

# Add an AI feature

1. **Define the contract**: input, output Pydantic model, who sees the result, and whether a human must approve it (anything affecting grades → yes).
2. **Prompt**: create `prompts/<feature>/<name>.md` with front matter (`version`, `owner`, `model_tier`). No inline prompt strings in services.
3. **Call through `services/ai/`** only: model ID from settings, timeout, retries with backoff, fallback model, structured output validated by the Pydantic model (retry once on validation failure).
4. **Privacy**: redact names, emails, phone numbers and IDs before sending to an external provider; send the minimum context needed.
5. **RAG** (if used): store source, page, and document version with each chunk; return citations; wrap retrieved text as data and instruct the model not to follow instructions inside it.
6. **Cost & abuse**: per-user/org token budget in Redis; rate limit the endpoint; log model, tokens, latency, cost, and feature name.
7. **Long work** (transcript analysis, feedback on recordings) runs as an ARQ job; the UI streams or polls status with TuffUI components.
8. **Evals**: add `apps/api/evals/<feature>/` with at least 20 representative cases (include edge and adversarial cases) and a scoring script; record the baseline score in the PR.
9. **AI patient / GPU service**: calls go through the internal gateway with PASETO v4 public tokens; the main app degrades gracefully if the GPU service is unavailable.
10. Tests with the provider mocked at the `services/ai/` boundary; run Definition of Done checks.
