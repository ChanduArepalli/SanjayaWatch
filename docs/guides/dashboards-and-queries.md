# Guide — dashboards, cards and query building

**Last reviewed:** 2026-12-11 · **Status:** shipped

A hands-on guide to the dashboard and query-editor features, with examples. Everything here works
against any connected environment; screenshots are omitted so the examples stay copy-pasteable.

## Dashboard cards

A dashboard page holds cards on a 12-column grid. Open **Add card** to choose one of three kinds.

### Saved query

Pick a saved query and (optionally) a card title. The card re-runs on the query's own refresh
interval and shows its chart or table. Use the card's ⋯ menu to switch chart/table, rename, resize,
edit the query, or remove it.

### Text note (Markdown)

A free-text card for context, links and running commentary. The body is rendered as Markdown:

```
# Deploy status
All services **green** as of this morning.

- api — ok
- db — ok, see [runbook](https://wiki.example.com/db)

Rollback: run `make rollback` and page on-call.
```

Supported: `#`/`##`/`###` headings, `**bold**`, `*italic*`/`_italic_`, `` `code` ``, `-`/`1.` lists,
`[text](https://…)` links (external links open in a new tab), blank line = new paragraph, single
newline = line break. Anything else renders as plain text, so notes can't inject markup.

### Heading

A borderless section divider — a large title with an optional subtitle — to split a long dashboard
into sections. Example: title `Revenue`, subtitle `Updated every 5 minutes`. It has no query and no
card border; drag, resize and remove it like any card.

## Arranging a dashboard

- **Resize** — card ⋯ → width (Tiny … Full) and height (Compact … Tall, plus ±1).
- **Reorder** — drag a card by its grip onto another card to drop it before that one.
- **Move to another page** — card ⋯ → **Move to page →** then pick a page. The card lands in a fresh
  row at the bottom of the target page. (Shown only when the dashboard has more than one page.)

### Pages

The Pages bar sits under the dashboard title. `+` adds a page. The **active page** has a ⋯ menu:

- **Rename page**
- **Duplicate page** — copies the page with all its cards
- **Move left / Move right** — reorder pages
- **Delete page** — asks to confirm (it removes the page and every card on it); hidden when only one
  page remains, so you can't delete the last page.

> There is no "row" object — the grid is free-form. To clear a band of cards, remove them
> individually, or use a **Heading** card to label a section.

## Query editor

- **Autocomplete** — tables, columns and keywords as you type. After `alias.` or `table.` it suggests
  that table's columns (e.g. `org.name`, `org.organisation_type`). Long table names are shown in
  full; the list grows up to a max width instead of truncating.
- **Tab to indent** — `Tab` inserts two spaces (indents the selected lines); `Shift+Tab` outdents.
  It no longer moves focus out of the editor.
- **Format** — the Format button, or `Shift+Alt+F`, auto-aligns the SQL (keywords lowercased).
  `{{variables}}`, `{{snippet: …}}` and `[[ optional ]]` clauses are preserved.

## Snippets

Snippets are reusable SQL fragments, referenced as `{{snippet: name}}` and expanded before the query
runs. Editing a snippet updates every query that uses it. Manage them from the **Snippets** dialog in
the query editor.

### Plain snippet

Body of a snippet named `active_users`:

```
status = 'active' and deleted_at is null
```

Used in a query:

```
select * from accounts_user where {{snippet: active_users}}
```

### Parameterised snippets (any table)

A snippet body can declare placeholders with `{{arg: name}}`, filled when the snippet is called. This
lets one snippet work on any table or column. Values must be plain SQL identifiers (optionally
`schema.name` or `alias.col`) — they are pasted into the SQL, so anything else is rejected.

Body of `recent_bounds`:

```
select min({{arg: ts}}) as first, max({{arg: ts}}) as last, count(*) as n
from {{arg: table}}
```

Call it, supplying the table and timestamp column:

```
{{snippet: recent_bounds(table=orders, ts=created_at)}}
```

When you click **Insert** on a snippet that declares args, the call is pre-filled as
`{{snippet: recent_bounds(table=, ts=)}}` so you only type the names.

### Worked example — adaptive time buckets on any table

A snippet named `adaptive_buckets` that sizes buckets from the data's own span (≤12h → 30 min,
≤24h → 1 hour, else 2 hours):

```
bounds as (
    select min({{arg: ts}}) as min_c, max({{arg: ts}}) as max_c
    from {{arg: table}}
    where {{arg: ts}} >= current_date
),
cfg as (
    select case
        when extract(epoch from (max_c - min_c)) <= 12*3600 then 1800
        when extract(epoch from (max_c - min_c)) <= 24*3600 then 3600
        else 7200
    end as bucket_seconds
    from bounds
)
```

Reuse it for any table by changing the args — here, orders by half-open bucket:

```
with {{snippet: adaptive_buckets(table=orders, ts=created_at)}}
select to_timestamp(floor(extract(epoch from o.created_at) / cfg.bucket_seconds) * cfg.bucket_seconds) as bucket,
       count(*) as total
from orders o, cfg
where o.created_at >= current_date
group by bucket
order by bucket;
```

Swap `table=orders, ts=created_at` for `table=customers_transaction, ts=created` to run the same
logic on transactions, adding your own `count(*) filter (where status = 1)` columns as needed.

## Notes

- **Saving a query** no longer re-reads the whole database schema, so saves are fast even on large
  databases.
- The **protected-environment** signal is the lock icon and the "(protected)" label in the
  environment switcher (the thin colour strip across the top has been removed).
