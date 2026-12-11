"use client";

import { useMemo, useState } from "react";
import type { ReactNode } from "react";

import { Input } from "@/components/ui/field";
import { ChevronIcon, ColumnsIcon, TableIcon } from "@/components/ui/icons";
import type { TableInfo } from "@/lib/api/types";
import { useDatabaseSchema } from "@/lib/queries/connections";
import { cn } from "@/lib/cn";

function qualify(table: TableInfo): string {
  return table.schema_name === "public" ? table.name : `${table.schema_name}.${table.name}`;
}

/** Short names for the verbose information_schema types, so the column name keeps room. */
const SHORT: Record<string, string> = {
  "timestamp with time zone": "timestamptz",
  "timestamp without time zone": "timestamp",
  "time with time zone": "timetz",
  "character varying": "varchar",
  "double precision": "float8",
  "boolean": "bool",
  integer: "int4",
  bigint: "int8",
  smallint: "int2",
  "character": "char",
  numeric: "numeric",
};

function shortType(type: string): string {
  return SHORT[type] ?? type;
}

/** Columns group under a table: name + datatype, with room for more groups (indexes, size) later. */
function ColumnsGroup({
  table,
  onInsert,
}: {
  table: TableInfo;
  onInsert: (text: string) => void;
}): ReactNode {
  const [open, setOpen] = useState(true);
  return (
    <div className="ml-5 border-l border-border pl-2">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center gap-1.5 rounded-lg px-1.5 py-1 text-left text-xs font-medium text-muted-foreground hover:bg-control"
      >
        <ChevronIcon size={12} className={cn("transition-transform", open && "rotate-90")} />
        <ColumnsIcon size={13} />
        Columns
        <span className="tabular-nums">({table.columns.length})</span>
      </button>
      {open ? (
        <ul className="mb-1 ml-3.5 flex flex-col border-l border-border pl-2">
          {table.columns.map((column) => (
            <li key={column.name}>
              <button
                type="button"
                onClick={() => onInsert(column.name)}
                title={`Insert ${column.name}`}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-1.5 py-1 text-left text-xs hover:bg-control"
              >
                <span className="flex min-w-0 flex-1 items-center gap-1.5">
                  <span className="truncate">{column.name}</span>
                  {!column.is_nullable ? (
                    <span className="shrink-0 text-[10px] text-muted-foreground" title="not null">
                      •
                    </span>
                  ) : null}
                </span>
                <span
                  className="max-w-[48%] shrink-0 truncate font-mono text-[11px] text-accent-ink"
                  title={column.type}
                >
                  {shortType(column.type)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {/* Later: Indexes, Constraints, Size, Row estimate. */}
    </div>
  );
}

function TableRow({
  table,
  label,
  indent,
  onInsert,
  onSelectStar,
}: {
  table: TableInfo;
  /** Short label to show (e.g. the model part inside a prefix group); defaults to the full name. */
  label?: string;
  /** Extra left padding when nested under a prefix group. */
  indent?: boolean;
  onInsert: (text: string) => void;
  onSelectStar: (qualified: string) => void;
}): ReactNode {
  const [open, setOpen] = useState(false);
  const qualified = qualify(table);
  return (
    <li>
      <div className={cn("group flex items-center gap-0.5", indent && "pl-3")}>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          title={qualified}
          className="flex min-w-0 flex-1 items-center gap-1 rounded-lg px-1.5 py-1.5 text-left text-sm hover:bg-control"
        >
          <ChevronIcon
            size={13}
            className={cn("shrink-0 text-muted-foreground transition-transform", open && "rotate-90")}
          />
          <TableIcon size={14} className="shrink-0 text-muted-foreground" />
          <span className="truncate">{label ?? qualified}</span>
          {table.kind === "view" ? (
            <span className="shrink-0 text-[10px] text-muted-foreground">view</span>
          ) : null}
        </button>
        <button
          type="button"
          onClick={() => onSelectStar(qualified)}
          title={`Query select * from ${qualified}`}
          className="shrink-0 rounded-full px-2 py-1 font-mono text-[11px] text-accent-ink opacity-70 hover:bg-control hover:opacity-100 focus:opacity-100"
        >
          SELECT *
        </button>
      </div>
      {open ? <ColumnsGroup table={table} onInsert={onInsert} /> : null}
    </li>
  );
}

/** Tables that share a name prefix (Django's `app_model`, e.g. accounts_employee) collapse under
 *  one heading; inside, each row shows just the part after the prefix. */
function PrefixGroup({
  prefix,
  tables,
  forceOpen,
  onInsert,
  onSelectStar,
}: {
  prefix: string;
  tables: TableInfo[];
  forceOpen: boolean;
  onInsert: (text: string) => void;
  onSelectStar: (qualified: string) => void;
}): ReactNode {
  const [open, setOpen] = useState(false);
  const show = open || forceOpen;
  return (
    <li>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={show}
        className="flex w-full items-center gap-1 rounded-lg px-1.5 py-1.5 text-left text-sm font-medium hover:bg-control"
      >
        <ChevronIcon
          size={13}
          className={cn("shrink-0 text-muted-foreground transition-transform", show && "rotate-90")}
        />
        <TableIcon size={14} className="shrink-0 text-accent-ink" />
        <span className="truncate">{prefix}</span>
        <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
          ({tables.length})
        </span>
      </button>
      {show ? (
        <ul className="ml-3 flex flex-col border-l border-border pl-1">
          {tables.map((table) => (
            <TableRow
              key={`${table.schema_name}.${table.name}`}
              table={table}
              label={table.name.slice(prefix.length + 1) || table.name}
              indent
              onInsert={onInsert}
              onSelectStar={onSelectStar}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

type SchemaNode =
  | { kind: "table"; table: TableInfo }
  | { kind: "group"; prefix: string; tables: TableInfo[] };

/** Build an ordered list: tables sharing a `prefix_` (2 or more) become one group; the rest stay
 *  as single rows, each in first-seen order. */
function groupTables(tables: TableInfo[]): SchemaNode[] {
  const order: string[] = [];
  const byPrefix = new Map<string, TableInfo[]>();
  for (const table of tables) {
    const us = table.name.indexOf("_");
    const prefix = us > 0 ? table.name.slice(0, us) : table.name;
    const list = byPrefix.get(prefix);
    if (list) {
      list.push(table);
    } else {
      byPrefix.set(prefix, [table]);
      order.push(prefix);
    }
  }
  return order.map((prefix) => {
    const group = byPrefix.get(prefix) as TableInfo[];
    return group.length > 1
      ? { kind: "group", prefix, tables: group }
      : { kind: "table", table: group[0] as TableInfo };
  });
}

/** Browse the selected database: expand a table to see its columns and datatypes. */
export function SchemaBrowser({
  workspaceId,
  environmentId,
  sourceId,
  onInsert,
  onSelectStar,
}: {
  workspaceId: string;
  environmentId: string;
  sourceId: string | null;
  onInsert: (text: string) => void;
  onSelectStar: (qualified: string) => void;
}): ReactNode {
  const schema = useDatabaseSchema(workspaceId, environmentId, sourceId);
  const [filter, setFilter] = useState("");
  const tables = useMemo(
    () =>
      (schema.data?.tables ?? []).filter((table) =>
        qualify(table).toLowerCase().includes(filter.toLowerCase()),
      ),
    [schema.data, filter],
  );
  const nodes = useMemo(() => groupTables(tables), [tables]);
  const filtering = filter.trim().length > 0;

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <Input
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        placeholder="Find a table"
        aria-label="Find a table"
        className="h-9 text-xs"
      />
      <div className="min-h-0 flex-1 overflow-auto text-sm">
        {sourceId === null ? (
          <p className="p-2 text-xs text-muted-foreground">Connect a database to browse its tables.</p>
        ) : schema.isPending ? (
          <p className="p-2 text-xs text-muted-foreground">Reading tables…</p>
        ) : schema.isError ? (
          <p className="p-2 text-xs text-destructive">Could not read the tables.</p>
        ) : tables.length === 0 ? (
          <p className="p-2 text-xs text-muted-foreground">No tables found.</p>
        ) : (
          <ul className="flex flex-col">
            {nodes.map((node) =>
              node.kind === "group" ? (
                <PrefixGroup
                  key={`g:${node.prefix}`}
                  prefix={node.prefix}
                  tables={node.tables}
                  forceOpen={filtering}
                  onInsert={onInsert}
                  onSelectStar={onSelectStar}
                />
              ) : (
                <TableRow
                  key={`${node.table.schema_name}.${node.table.name}`}
                  table={node.table}
                  onInsert={onInsert}
                  onSelectStar={onSelectStar}
                />
              ),
            )}
          </ul>
        )}
      </div>
    </div>
  );
}
