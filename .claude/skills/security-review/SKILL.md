---
name: security-review
description: Review the current branch diff for security and privacy issues against OWASP ASVS L2, OWASP LLM Top 10, and Beyond OSCE rules (PASETO, Argon2id, signed video URLs, role + ownership checks, PII). Use before merging auth, video, AI, upload, or admin changes, or when asked for a security review.
---

# Security review

Review `git diff main...HEAD`. For each finding give: file:line, severity (critical/high/medium/low), the concrete attack scenario, and the fix. Do not report style issues.

Checklist:
- **AuthN**: PASETO v4 only; token lifetimes; refresh rotation; no JWT anywhere; Argon2id params unchanged; MFA enforced for admin/mentor.
- **AuthZ**: every route has a role guard **and** ownership check; IDOR via `public_id`; 404 vs 403 doesn't leak existence.
- **Video**: no public bucket paths; signed URLs short TTL, bound to user + enrolment; HLS keys behind auth; recording access audited.
- **Input**: validation at boundaries; file uploads checked by content and size; no raw SQL string building; path traversal.
- **Output**: Problem Details errors with no stack traces or internals; no secrets/PII/signed URLs in logs.
- **Web**: CSP, CORS allowlist, CSRF on cookie-auth mutations, `dangerouslySetInnerHTML`, open redirects.
- **AI**: prompt injection via retrieved/user content; PII sent to providers; unbounded token spend; model output used without validation.
- **Abuse**: rate limits on auth, OTP, AI, signed-URL issuance; idempotency on bookings/payments.
- **Supply chain**: new dependencies justified, pinned, licence-compatible, not on the banned list.
- **Privacy**: consent before recording; retention honoured; deletion cascades.

End with a verdict: *block*, *fix before merge*, or *ok to merge*.
