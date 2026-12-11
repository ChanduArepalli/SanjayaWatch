"use client";

import type { ReactNode } from "react";

import { Card } from "@/components/ui/card";

function Code({ children }: { children: string }): ReactNode {
  return (
    <pre className="overflow-auto rounded-2xl border border-border bg-card-solid p-3 font-mono text-xs leading-relaxed text-foreground">
      <code>{children}</code>
    </pre>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }): ReactNode {
  return (
    <Card className="flex flex-col gap-3 p-5">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      {children}
    </Card>
  );
}

const MARKDOWN_NOTE = `# Deploy status
All services **green** as of this morning.

- api — ok
- db — ok, see [runbook](https://wiki.example.com/db)

Rollback: run \`make rollback\` and page on-call.`;

const ADAPTIVE_SNIPPET = `bounds as (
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
)`;

const ADAPTIVE_USE = `with {{snippet: adaptive_buckets(table=orders, ts=created_at)}}
select to_timestamp(floor(extract(epoch from o.created_at) / cfg.bucket_seconds) * cfg.bucket_seconds) as bucket,
       count(*) as total
from orders o, cfg
where o.created_at >= current_date
group by bucket
order by bucket;`;

/** In-app feature guide for dashboards, cards and query building. */
export function GuideView(): ReactNode {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5 p-4 pb-16">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Guide</h1>
        <p className="text-sm text-muted-foreground">
          How to build dashboards, arrange cards and write queries. Examples are copy-pasteable.
        </p>
      </header>

      <Section title="Dashboard cards">
        <p className="text-sm text-muted-foreground">
          A dashboard page holds cards on a 12-column grid. <strong>Add card</strong> offers three
          kinds:
        </p>
        <ul className="ml-5 list-disc text-sm">
          <li>
            <strong>Saved query</strong> — a saved query&apos;s chart or table; re-runs on its refresh
            interval. The ⋯ menu switches chart/table, renames, resizes, edits or removes it.
          </li>
          <li>
            <strong>Text note</strong> — free text rendered as Markdown (see below).
          </li>
          <li>
            <strong>Heading</strong> — a borderless section divider: a large title with an optional
            subtitle, to split a long dashboard into sections.
          </li>
        </ul>
        <p className="text-sm text-muted-foreground">A text note body supports Markdown:</p>
        <Code>{MARKDOWN_NOTE}</Code>
        <p className="text-sm text-muted-foreground">
          Supported: <code>#</code>/<code>##</code>/<code>###</code> headings, <code>**bold**</code>,{" "}
          <code>*italic*</code>, <code>`code`</code>, <code>-</code>/<code>1.</code> lists, and{" "}
          <code>[text](https://…)</code> links (external links open in a new tab). Anything else
          renders as plain text.
        </p>
      </Section>

      <Section title="Arranging a dashboard">
        <ul className="ml-5 list-disc text-sm">
          <li>
            <strong>Resize</strong> — card ⋯ → width (Tiny … Full) and height (Compact … Tall, ±1).
          </li>
          <li>
            <strong>Reorder</strong> — drag a card by its grip onto another card to drop it before it.
          </li>
          <li>
            <strong>Move to another page</strong> — card ⋯ → <strong>Move to page →</strong>, then
            pick a page. Shown only when the dashboard has more than one page.
          </li>
        </ul>
        <p className="text-sm text-muted-foreground">
          <strong>Pages:</strong> the <code>+</code> in the Pages bar adds a page. The active page has
          a ⋯ menu to <strong>rename</strong>, <strong>duplicate</strong>,{" "}
          <strong>move left / right</strong> and <strong>delete</strong> (delete confirms first and is
          hidden when only one page remains). There is no &quot;row&quot; object — the grid is
          free-form; use a Heading card to label a section.
        </p>
      </Section>

      <Section title="Query editor">
        <ul className="ml-5 list-disc text-sm">
          <li>
            <strong>Autocomplete</strong> — tables, columns and keywords. After <code>alias.</code> or{" "}
            <code>table.</code> it suggests that table&apos;s columns (e.g. <code>org.name</code>).
            Long names are shown in full.
          </li>
          <li>
            <strong>Tab to indent</strong> — <code>Tab</code> inserts two spaces (indents selected
            lines); <code>Shift+Tab</code> outdents.
          </li>
          <li>
            <strong>Format</strong> — the Format button or <code>Shift+Alt+F</code> auto-aligns the
            SQL. Variables, snippets and <code>[[ optional ]]</code> clauses are preserved.
          </li>
        </ul>
      </Section>

      <Section title="Snippets">
        <p className="text-sm text-muted-foreground">
          Reusable SQL fragments, referenced as <code>{"{{snippet: name}}"}</code> and expanded before
          the query runs. Editing a snippet updates every query that uses it. A body can declare{" "}
          <code>{"{{arg: name}}"}</code> placeholders, filled when the snippet is called — so one
          snippet works on any table. Argument values must be plain identifiers (optionally{" "}
          <code>schema.name</code>); anything else is rejected.
        </p>
        <p className="text-sm text-muted-foreground">
          Example — an adaptive time-bucket snippet named <code>adaptive_buckets</code> (≤12h → 30m,
          ≤24h → 1h, else 2h):
        </p>
        <Code>{ADAPTIVE_SNIPPET}</Code>
        <p className="text-sm text-muted-foreground">Reuse it on any table by changing the args:</p>
        <Code>{ADAPTIVE_USE}</Code>
        <p className="text-sm text-muted-foreground">
          Swap <code>table=orders, ts=created_at</code> for{" "}
          <code>table=customers_transaction, ts=created</code> to run the same logic on transactions.
          Clicking <strong>Insert</strong> on a snippet that declares args pre-fills the call as{" "}
          <code>{"{{snippet: name(key=, …)}}"}</code> so you only type the names.
        </p>
      </Section>
    </div>
  );
}
