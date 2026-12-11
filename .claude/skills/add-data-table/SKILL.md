---
name: add-data-table
description: Build an admin/mentor/learner list screen in apps/web with TanStack Table + TanStack Query, server-side pagination/sorting/filtering, on TuffUI/shadcn. Use for any list or grid of records.
---

# Add a data table screen

1. **Check TuffUI** for an existing block/screen that fits; build on it.
2. **API**: confirm the list endpoint supports cursor or offset pagination, sort, and filters. If not, use the `add-endpoint` skill first.
3. **Types**: use generated API client types; validate the response with `zod` at the boundary.
4. **Server state**: TanStack Query hook in `apps/web/lib/queries/<domain>.ts`; query key includes pagination, sort, and filters; calls go through the authenticated fetch wrapper and endpoint constants.
5. **Table**: `@tanstack/react-table` with `manualPagination`, `manualSorting`, `manualFiltering`; shadcn `Table` + Data Table pattern; column defs in `<domain>-columns.tsx`.
6. **URL state**: pagination/sort/filter mirrored in search params so views are shareable and back-button safe.
7. **States**: loading skeleton, empty state, error state (Problem Details `title`/`detail`), and row actions with confirmation for destructive ones.
8. **Rules**: dates via `dayjs`; colors via theme tokens / `oklch()`; icons via useAnimations → IconMCP; container queries (`@md:`) for responsiveness; keyboard accessible; respect `prefers-reduced-motion`.
9. **Tests**: unit test for column formatting; Playwright for the critical flow if the table drives an admin action.
10. Run the Definition of Done checks.
