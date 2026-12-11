"use client";

import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { useMemo, useState } from "react";
import type { DragEvent, ReactNode } from "react";

import { ArrowDownIcon, ArrowUpIcon, CopyIcon, DragIcon, ExpandIcon } from "@/components/ui/icons";
import type { Cell, CompositeColumn, ConditionalRule, ResultColumn } from "@/lib/api/types";
import { isNumericColumn, isTimeColumn } from "@/lib/charts/shape";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { cellClass, rowClass } from "@/lib/table/conditional";
import { useDisplay } from "@/lib/display/context";

type Row = Cell[];
type Member = { name: string; index: number; column: ResultColumn };
/** One token inside a composite cell row: a source column or a literal string. */
type Part = { kind: "col"; member: Member } | { kind: "text"; text: string };
/** A displayed column is one source column, a group of columns stacked in one cell, or a custom
 *  composite column whose rows hold side-by-side cells and literal text. */
type DisplayColumn =
  | { id: string; kind: "single"; header: string; numeric: boolean; member: Member }
  | { id: string; kind: "stack"; header: string; anchor: number; members: Member[] }
  | { id: string; kind: "composite"; header: string; anchor: number; rows: Part[][] };

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric },
});
const helper = createColumnHelper<typeof features, Row>();

/** Resolve saved column groups and composite columns into an ordered list of display columns.
 *  Composite columns are built first and consume the source columns they reference; remaining
 *  columns may then be stacked by `groups`; anything left stays a single column, in order. A
 *  grouped/composite column takes the position of its first referenced member. */
function displayColumns(
  columns: ResultColumn[],
  groups: string[][],
  composites: CompositeColumn[],
  order: string[] = [],
): DisplayColumn[] {
  const indexByName = new Map(columns.map((c, i) => [c.name, i]));
  const memberOf = new Map<number, number>(); // source index -> anchor index
  const anchored = new Map<number, DisplayColumn>();
  const member = (i: number): Member => ({
    name: columns[i]?.name ?? "",
    index: i,
    column: columns[i] as ResultColumn,
  });

  composites.forEach((composite, ci) => {
    const refs: number[] = [];
    const rows: Part[][] = composite.rows.map((row) =>
      row.flatMap((cell): Part[] => {
        if (cell.text != null && cell.text !== "") return [{ kind: "text", text: cell.text }];
        if (cell.column != null) {
          const i = indexByName.get(cell.column);
          if (i === undefined) return [];
          refs.push(i);
          return [{ kind: "col", member: member(i) }];
        }
        return [];
      }),
    );
    if (refs.length === 0) return;
    const anchor = Math.min(...refs);
    const header = composite.label || refs.map((i) => columns[i]?.name ?? "").join(" · ");
    anchored.set(anchor, { id: `x${ci}`, kind: "composite", header, anchor, rows });
    for (const i of refs) memberOf.set(i, anchor);
  });

  groups.forEach((names) => {
    const members = names
      .map((name) => indexByName.get(name))
      .filter((i): i is number => i !== undefined && !memberOf.has(i))
      .map(member);
    if (members.length === 0) return;
    const anchor = members[0]?.index ?? 0;
    anchored.set(anchor, {
      id: `g${anchor}`,
      kind: "stack",
      header: members.map((m) => m.name).join(" · "),
      anchor,
      members,
    });
    for (const m of members) memberOf.set(m.index, anchor);
  });

  const out: DisplayColumn[] = [];
  columns.forEach((column, index) => {
    const anchor = memberOf.get(index);
    if (anchor !== undefined && anchor !== index) return; // folded into an earlier column
    const built = anchored.get(index);
    if (built) {
      out.push(built);
    } else {
      out.push({
        id: `c${index}`,
        kind: "single",
        header: column.name,
        numeric: isNumericColumn(column),
        member: member(index),
      });
    }
  });

  // Apply the saved left-to-right order. A column's "representative" is its own name (single) or
  // its first member's name (stack / composite). Listed columns come first in the given order;
  // the rest keep their query order after them.
  if (order.length > 0) {
    const rep = (dc: DisplayColumn): string => columns[anchorIndex(dc)]?.name ?? "";
    const rank = new Map(order.map((name, i) => [name, i]));
    out.sort((a, b) => {
      const ra = rank.get(rep(a)) ?? Number.MAX_SAFE_INTEGER;
      const rb = rank.get(rep(b)) ?? Number.MAX_SAFE_INTEGER;
      return ra - rb; // stable sort keeps unlisted columns in their original order
    });
  }
  return out;
}

/** The representative column name of a display column (used for `column_order`). */
function repName(dc: DisplayColumn, columns: ResultColumn[]): string {
  return columns[anchorIndex(dc)]?.name ?? "";
}

function anchorIndex(dc: DisplayColumn): number {
  return dc.kind === "single" ? dc.member.index : dc.anchor;
}

export function ResultTable({
  columns,
  rows,
  columnGroups = [],
  compositeColumns = [],
  stackLabels = true,
  imageColumns = [],
  badgeColumns = [],
  copyColumns = [],
  conditionalRules = [],
  columnOrder = [],
  onReorder,
  onRowOpen,
}: {
  columns: ResultColumn[];
  rows: Row[];
  columnGroups?: string[][];
  compositeColumns?: CompositeColumn[];
  stackLabels?: boolean;
  imageColumns?: string[];
  badgeColumns?: string[];
  copyColumns?: string[];
  conditionalRules?: ConditionalRule[];
  columnOrder?: string[];
  /** When set, column headers can be dragged to reorder; receives the new representative order. */
  onReorder?: (order: string[]) => void;
  /** When set, rows are clickable; receives the clicked row's values keyed by column name. */
  onRowOpen?: (values: Record<string, Cell>) => void;
}): ReactNode {
  const imageSet = useMemo(() => new Set(imageColumns), [imageColumns]);
  const badgeSet = useMemo(() => new Set(badgeColumns), [badgeColumns]);
  const copySet = useMemo(() => new Set(copyColumns), [copyColumns]);
  const indexByName = useMemo(() => new Map(columns.map((c, i) => [c.name, i])), [columns]);
  const [detail, setDetail] = useState<{ label: string; value: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const copyText = (text: string): void => {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    });
  };
  const d = useDisplay();
  const displayed = useMemo(
    () => displayColumns(columns, columnGroups, compositeColumns, columnOrder),
    [columns, columnGroups, compositeColumns, columnOrder],
  );
  const [dragId, setDragId] = useState<string | null>(null);

  /** Drop the dragged display column before the target, then report the new representative order. */
  const reorderTo = (targetId: string): void => {
    if (onReorder === undefined || dragId === null || dragId === targetId) return;
    const ids = displayed.map((dc) => dc.id);
    const from = ids.indexOf(dragId);
    const to = ids.indexOf(targetId);
    if (from < 0 || to < 0) return;
    const next = [...displayed];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved as DisplayColumn);
    onReorder(next.map((dc) => repName(dc, columns)));
  };

  const show = (cell: Cell | undefined, column: ResultColumn): string => {
    if (cell === null || cell === undefined) return "";
    if (isTimeColumn(column) && typeof cell === "string") return d.cell(cell, column.type);
    if (typeof cell === "boolean") return cell ? "true" : "false";
    return String(cell);
  };

  const nullSpan = <span className="text-muted-foreground">null</span>;

  const value = (row: Row, m: Member): ReactNode => {
    const raw = row[m.index];
    if (raw === null || raw === undefined || raw === "") return nullSpan;
    if (imageSet.has(m.name) && typeof raw === "string") {
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={raw}
          alt={m.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="inline-block size-8 rounded-md object-cover align-middle ring-1 ring-border"
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
      );
    }
    const text = show(raw, m.column);
    if (badgeSet.has(m.name)) {
      return (
        <span
          title={text}
          className="inline-flex max-w-full items-center truncate rounded-full bg-control px-2 py-0.5 text-xs font-medium text-muted-foreground ring-1 ring-border/60"
        >
          {text}
        </span>
      );
    }
    if (copySet.has(m.name)) {
      const iconBtn =
        "shrink-0 rounded p-0.5 text-muted-foreground opacity-0 hover:text-foreground group-hover/cp:opacity-100 focus:opacity-100";
      return (
        <span className="group/cp inline-flex min-w-0 max-w-full items-center gap-1 align-bottom">
          <span className="min-w-0 truncate" title={text}>
            {text}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              copyText(text);
            }}
            title="Copy value"
            aria-label="Copy value"
            className={iconBtn}
          >
            <CopyIcon size={12} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setDetail({ label: m.name, value: text });
            }}
            title="View details"
            aria-label="View details"
            className={iconBtn}
          >
            <ExpandIcon size={12} />
          </button>
        </span>
      );
    }
    return <span title={text}>{text}</span>;
  };

  const tableColumns = useMemo(
    () =>
      helper.columns(
        displayed.map((dc) =>
          helper.accessor((row: Row) => row[anchorIndex(dc)] ?? null, {
            id: dc.id,
            header: dc.header,
            sortUndefined: "last",
            cell: (ctx) => {
              const row = ctx.row.original;
              if (dc.kind === "single") return value(row, dc.member);
              if (dc.kind === "stack") {
                return (
                  <div className="flex flex-col gap-0.5 py-0.5">
                    {dc.members.map((m) => (
                      <div key={m.name} className="flex gap-2 leading-tight">
                        {stackLabels ? (
                          <span className="shrink-0 text-[10px] text-muted-foreground">
                            {m.name}
                          </span>
                        ) : null}
                        <span className="min-w-0 truncate">{value(row, m)}</span>
                      </div>
                    ))}
                  </div>
                );
              }
              return (
                <div className="flex flex-col gap-0.5 py-0.5">
                  {dc.rows.map((parts, ri) => (
                    <div
                      key={ri}
                      className="flex items-baseline gap-1 leading-tight whitespace-nowrap"
                    >
                      {parts.map((part, pi) =>
                        part.kind === "text" ? (
                          <span key={pi} className="text-muted-foreground">
                            {part.text}
                          </span>
                        ) : (
                          <span key={pi} className="inline-flex items-baseline gap-1">
                            {stackLabels ? (
                              <span className="text-[10px] text-muted-foreground">
                                {part.member.name}
                              </span>
                            ) : null}
                            <span className="inline-block max-w-[18rem] truncate align-bottom">
                              {value(row, part.member)}
                            </span>
                          </span>
                        ),
                      )}
                    </div>
                  ))}
                </div>
              );
            },
          }),
        ),
      ),
    // show depends on d (formatters) and stackLabels; recompute when they change
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [displayed, d, stackLabels, imageSet, badgeSet, copySet],
  );

  const table = useTable({ features, columns: tableColumns, data: rows });
  const byId = new Map(displayed.map((dc) => [dc.id, dc]));

  return (
    <div className="h-full min-h-0 overflow-auto rounded-2xl border border-border bg-[var(--chart-surface)]/60">
      <table className="w-full border-collapse text-sm">
        <thead className="sticky top-0 bg-[var(--chart-surface)]">
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => {
                const dc = byId.get(header.column.id);
                const numeric = dc?.kind === "single" && dc.numeric;
                const sorted = header.column.getIsSorted();
                return (
                  <th
                    key={header.id}
                    scope="col"
                    aria-sort={
                      sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : "none"
                    }
                    {...(onReorder
                      ? {
                          onDragOver: (e: DragEvent) => e.preventDefault(),
                          onDrop: (e: DragEvent) => {
                            e.preventDefault();
                            reorderTo(header.column.id);
                            setDragId(null);
                          },
                        }
                      : {})}
                    className={cn(
                      "px-3 py-2 font-medium whitespace-nowrap text-muted-foreground",
                      numeric ? "text-right" : "text-left",
                      onReorder && dragId === header.column.id && "opacity-50",
                    )}
                  >
                    <span className="inline-flex items-center gap-1">
                      {onReorder ? (
                        <span
                          draggable
                          onDragStart={() => setDragId(header.column.id)}
                          onDragEnd={() => setDragId(null)}
                          title="Drag to reorder"
                          aria-label="Drag to reorder column"
                          className="cursor-grab text-muted-foreground/60 hover:text-foreground active:cursor-grabbing"
                        >
                          <DragIcon size={12} />
                        </span>
                      ) : null}
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 hover:text-foreground"
                        onClick={header.column.getToggleSortingHandler()}
                      >
                        <table.FlexRender header={header} />
                        {sorted === "asc" ? (
                          <ArrowUpIcon size={12} />
                        ) : sorted === "desc" ? (
                          <ArrowDownIcon size={12} />
                        ) : null}
                      </button>
                    </span>
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => (
            <tr
              key={row.id}
              className={cn(
                "border-t border-border/70",
                rowClass(row.original, indexByName, conditionalRules),
                onRowOpen && "cursor-pointer hover:bg-control/60",
              )}
              {...(onRowOpen
                ? {
                    onClick: () => {
                      const src = row.original;
                      const values: Record<string, Cell> = {};
                      columns.forEach((c, i) => {
                        values[c.name] = src[i] ?? null;
                      });
                      onRowOpen(values);
                    },
                  }
                : {})}
            >
              {row.getAllCells().map((cell) => {
                const dc = byId.get(cell.column.id);
                const numeric = dc?.kind === "single" && dc.numeric;
                const cf =
                  dc?.kind === "single"
                    ? cellClass(dc.member.name, row.original, dc.member.index, conditionalRules)
                    : "";
                return (
                  <td
                    key={cell.id}
                    className={cn(
                      "max-w-80 px-3 py-1.5 align-top",
                      numeric && "text-right tabular-nums",
                      dc?.kind === "single" && "truncate",
                      cf,
                    )}
                  >
                    <table.FlexRender cell={cell} />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <Dialog
        open={detail !== null}
        onClose={() => setDetail(null)}
        title={detail?.label ?? "Details"}
        width="max-w-2xl"
      >
        <div className="flex flex-col gap-3 p-4">
          <pre className="max-h-[60vh] overflow-auto rounded-2xl bg-control p-3 font-mono text-xs break-words whitespace-pre-wrap">
            {detail?.value}
          </pre>
          <div className="flex justify-end">
            <Button onClick={() => copyText(detail?.value ?? "")}>
              <CopyIcon size={14} /> {copied ? "Copied" : "Copy"}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
