"use client";

import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { Dialog } from "@/components/ui/dialog";
import { endpoints } from "@/lib/api/endpoints";
import { api } from "@/lib/api/fetcher";
import type { Cell, QueryResult, RowDetail } from "@/lib/api/types";
import { useDisplay } from "@/lib/display/context";

type Values = Record<string, Cell>;

/** Render one detail value by its configured type. */
function FieldValue({ type, value }: { type: string; value: Cell }): ReactNode {
  if (value === null || value === undefined || value === "") {
    return <span className="text-muted-foreground">—</span>;
  }
  const text = String(value);
  if (type === "image") {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={text}
        alt=""
        referrerPolicy="no-referrer"
        className="max-h-56 rounded-lg object-contain ring-1 ring-border"
      />
    );
  }
  if (type === "pdf") {
    return (
      <div className="flex flex-col gap-2">
        <object data={text} type="application/pdf" className="h-72 w-full rounded-lg ring-1 ring-border">
          <a href={text} target="_blank" rel="noreferrer" className="text-accent-ink underline">
            Open PDF
          </a>
        </object>
      </div>
    );
  }
  if (type === "link") {
    return (
      <a href={text} target="_blank" rel="noreferrer" className="break-all text-accent-ink underline">
        {text}
      </a>
    );
  }
  if (type === "code") {
    return (
      <pre className="max-h-72 overflow-auto rounded-lg bg-control p-3 font-mono text-xs whitespace-pre-wrap">
        {text}
      </pre>
    );
  }
  return <span className="break-words">{text}</span>;
}

/** Click-through detail modal: runs the configured query with the clicked row's values bound to
 *  its {{variables}}, then shows the returned row as labelled, typed fields. */
export function RowDetailModal({
  open,
  onClose,
  config,
  values,
  workspaceId,
  environmentId,
  sourceId,
}: {
  open: boolean;
  onClose: () => void;
  config: RowDetail;
  values: Values | null;
  workspaceId: string;
  environmentId: string;
  sourceId: string | null;
}): ReactNode {
  const d = useDisplay();
  // Each mapped {{var}} takes the clicked row's column value. Declare its type from the value so a
  // numeric key binds as a number (otherwise `id = {{id}}` compares integer to text and fails).
  const vars: Record<string, string | number> = {};
  const parameters: { name: string; type: "text" | "number"; required: boolean }[] = [];
  for (const [name, column] of Object.entries(config.param_columns ?? {})) {
    const v = values?.[column];
    const isNumber = typeof v === "number";
    vars[name] = isNumber ? v : v === null || v === undefined ? "" : String(v);
    parameters.push({ name, type: isNumber ? "number" : "text", required: false });
  }

  const result = useQuery<QueryResult>({
    queryKey: ["row-detail", workspaceId, environmentId, config.query, config.source_id, vars],
    enabled: open && values !== null && config.query.trim().length > 0,
    queryFn: () =>
      api<QueryResult>(endpoints.queries(workspaceId, environmentId), "POST", {
        sql: config.query,
        source_id: config.source_id ?? sourceId,
        parameters,
        values: vars,
      }),
    retry: false,
    staleTime: 0,
  });

  const columns = result.data?.columns ?? [];
  const row = result.data?.rows?.[0];
  const configured = config.fields ?? [];
  const fields =
    configured.length > 0
      ? configured.map((f) => ({
          label: f.label || f.column,
          type: f.type,
          index: columns.findIndex((c) => c.name === f.column),
        }))
      : columns.map((c, i) => ({ label: c.name, type: "text", index: i }));

  return (
    <Dialog open={open} onClose={onClose} title={config.title || "Details"} width="max-w-2xl">
      <div className="flex flex-col gap-3 p-4">
        {result.isError ? (
          <p className="text-sm text-destructive">Could not load the details.</p>
        ) : result.isPending ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : row === undefined ? (
          <p className="text-sm text-muted-foreground">No matching detail row.</p>
        ) : (
          <dl className="flex flex-col divide-y divide-border/70">
            {fields.map((f, i) => (
              <div key={i} className="grid grid-cols-[10rem_1fr] gap-3 py-2">
                <dt className="text-xs font-medium text-muted-foreground">{f.label}</dt>
                <dd className="min-w-0 text-sm">
                  {f.index < 0 ? (
                    <span className="text-muted-foreground">—</span>
                  ) : (
                    <FieldValue type={f.type} value={row[f.index] ?? null} />
                  )}
                </dd>
              </div>
            ))}
          </dl>
        )}
        <p className="text-right text-[11px] text-muted-foreground">
          {result.data ? `${result.data.row_count} row(s) · ${d.timestamp(result.data.fetched_at)}` : ""}
        </p>
      </div>
    </Dialog>
  );
}
