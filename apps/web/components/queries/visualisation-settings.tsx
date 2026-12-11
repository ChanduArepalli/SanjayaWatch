"use client";

import type { ReactNode } from "react";

import { Field, Input, Select, selectChevron } from "@/components/ui/field";
import type {
  CompositeCell,
  CompositeColumn,
  ConditionalRule,
  DetailField,
  ResultColumn,
  RowDetail,
  Visualisation,
  VisualisationType,
} from "@/lib/api/types";
import { isNumericColumn, resolveAxes } from "@/lib/charts/shape";
import { PlusIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { CF_OPS, CF_OP_LABEL, CF_STYLES } from "@/lib/table/conditional";

export const CHART_TYPES: { value: VisualisationType; label: string }[] = [
  { value: "table", label: "Table" },
  { value: "line", label: "Line" },
  { value: "area", label: "Area" },
  { value: "bar", label: "Bar" },
  { value: "pie", label: "Donut" },
  { value: "stat", label: "Number" },
];

export const DEFAULT_VISUALISATION: Visualisation = {
  type: "line",
  x: null,
  y: [],
  series: null,
  stacked: false,
  unit: null,
  decimals: null,
  column_groups: [],
  stack_labels: true,
  composite_columns: [],
  image_columns: [],
  badge_columns: [],
  copy_columns: [],
  column_order: [],
  row_detail: null,
  conditional_rules: [],
};

export function ChartTypePicker({
  value,
  onChange,
}: {
  value: VisualisationType;
  onChange: (value: VisualisationType) => void;
}): ReactNode {
  return (
    <div role="radiogroup" aria-label="Chart type" className="flex flex-wrap gap-1 rounded-full bg-control p-1">
      {CHART_TYPES.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            "rounded-full px-3 py-1.5 text-xs font-medium",
            value === option.value
              ? "bg-card-solid text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Build custom table columns: pick columns to stack together into one column (shown on separate
 *  lines). Useful for a compact table, e.g. name over email, or city / region / country. */
function ColumnGroupsEditor({
  columns,
  groups,
  onChange,
}: {
  columns: ResultColumn[];
  groups: string[][];
  onChange: (groups: string[][]) => void;
}): ReactNode {
  const used = new Set(groups.flat());
  const available = columns.map((c) => c.name).filter((name) => !used.has(name));

  const update = (next: string[][]): void => onChange(next.filter((group) => group.length > 0));
  const addColumn = (groupIndex: number, name: string): void =>
    update(groups.map((group, i) => (i === groupIndex ? [...group, name] : group)));
  const removeColumn = (groupIndex: number, name: string): void =>
    update(groups.map((group, i) => (i === groupIndex ? group.filter((n) => n !== name) : group)));

  return (
    <div className="flex flex-col gap-2">
      <p className="px-1 text-xs font-medium text-muted-foreground">
        Custom columns — stack columns into one
      </p>
      <div className="flex flex-col gap-2">
        {groups.map((group, groupIndex) => (
          <div key={groupIndex} className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-control p-2">
            {group.map((name) => (
              <span
                key={name}
                className="inline-flex items-center gap-1 rounded-full bg-card-solid px-2 py-0.5 text-xs"
              >
                {name}
                <button
                  type="button"
                  onClick={() => removeColumn(groupIndex, name)}
                  aria-label={`Remove ${name}`}
                  className="text-muted-foreground hover:text-destructive"
                >
                  ×
                </button>
              </span>
            ))}
            {group.length < 4 && available.length > 0 ? (
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value !== "") addColumn(groupIndex, e.target.value);
                }}
                aria-label="Add a column to this group"
                className={cn(selectChevron, "h-7 rounded-full border border-border bg-card-solid pr-7 pl-2 text-xs")}
              >
                <option value="">+ column</option>
                {available.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            ) : null}
          </div>
        ))}
      </div>
      {available.length > 0 ? (
        <button
          type="button"
          onClick={() => onChange([...groups, []])}
          className="inline-flex w-fit items-center gap-1 rounded-full px-2 py-1 text-xs text-accent-ink hover:bg-control"
        >
          <PlusIcon size={12} /> New stacked column
        </button>
      ) : null}
    </div>
  );
}

/** Drop the half-finished composite cells/rows/columns the editor allows while building, so the
 *  payload satisfies the API (every cell needs exactly one of column/text; rows can't be empty). */
export function cleanVisualisation(value: Visualisation): Visualisation {
  const composites: CompositeColumn[] = [];
  for (const col of value.composite_columns ?? []) {
    const rows: CompositeCell[][] = [];
    for (const row of col.rows ?? []) {
      const cells: CompositeCell[] = [];
      for (const cell of row) {
        if (cell.column) cells.push({ column: cell.column });
        else if (cell.text) cells.push({ text: cell.text });
      }
      if (cells.length > 0) rows.push(cells);
    }
    if (rows.length > 0) composites.push({ label: col.label ?? "", rows });
  }
  const rd = value.row_detail;
  const row_detail: RowDetail | null =
    rd && rd.enabled
      ? {
          ...rd,
          param_columns: Object.fromEntries(
            Object.entries(rd.param_columns ?? {}).filter(([, col]) => col),
          ),
          fields: (rd.fields ?? []).filter((f) => f.column.trim().length > 0),
        }
      : rd && (rd.query || (rd.fields ?? []).length || rd.title)
        ? { ...rd, enabled: false }
        : null;
  const conditional_rules = (value.conditional_rules ?? []).filter((r) => r.column.trim().length > 0);
  return { ...value, composite_columns: composites, row_detail, conditional_rules };
}

/** Build richer custom columns: each row holds cells side by side (source columns and fixed text),
 *  and rows stack top to bottom. E.g. first_name · " " · last_name on one line, city on the next. */
function CompositeColumnsEditor({
  columns,
  value,
  onChange,
}: {
  columns: ResultColumn[];
  value: CompositeColumn[];
  onChange: (value: CompositeColumn[]) => void;
}): ReactNode {
  const names = columns.map((c) => c.name);

  const editCol = (ci: number, patch: Partial<CompositeColumn>): void =>
    onChange(value.map((col, i) => (i === ci ? { ...col, ...patch } : col)));
  const editRows = (ci: number, rows: CompositeColumn["rows"]): void => editCol(ci, { rows });
  const addColumn = (): void =>
    onChange([...value, { label: "", rows: [[{ column: names[0] ?? "" }]] }]);
  const removeColumn = (ci: number): void => onChange(value.filter((_, i) => i !== ci));

  return (
    <div className="flex flex-col gap-2">
      <p className="px-1 text-xs font-medium text-muted-foreground">
        Custom layout columns — side by side and stacked
      </p>
      {value.map((col, ci) => {
        const rows = col.rows ?? [];
        const setRows = (next: CompositeColumn["rows"]): void => editRows(ci, next);
        const addRow = (): void => setRows([...rows, [{ column: names[0] ?? "" }]]);
        const removeRow = (ri: number): void => setRows(rows.filter((_, i) => i !== ri));
        const addCell = (ri: number, cell: { column?: string; text?: string }): void =>
          setRows(rows.map((row, i) => (i === ri ? [...row, cell] : row)));
        const removeCell = (ri: number, cei: number): void =>
          setRows(rows.map((row, i) => (i === ri ? row.filter((_, j) => j !== cei) : row)));
        const setText = (ri: number, cei: number, text: string): void =>
          setRows(
            rows.map((row, i) =>
              i === ri ? row.map((c, j) => (j === cei ? { text } : c)) : row,
            ),
          );

        return (
          <div key={ci} className="flex flex-col gap-2 rounded-2xl bg-control p-2">
            <div className="flex items-center gap-2">
              <input
                value={col.label ?? ""}
                maxLength={120}
                placeholder="Column heading (optional)"
                onChange={(e) => editCol(ci, { label: e.target.value })}
                className="h-7 flex-1 rounded-full border border-border bg-card-solid px-3 text-xs"
              />
              <button
                type="button"
                onClick={() => removeColumn(ci)}
                aria-label="Remove this custom column"
                className="rounded-full px-2 py-0.5 text-xs text-muted-foreground hover:text-destructive"
              >
                Remove
              </button>
            </div>
            {rows.map((row, ri) => (
              <div
                key={ri}
                className="flex flex-wrap items-center gap-1.5 rounded-xl bg-card-solid/60 p-1.5"
              >
                {row.map((cell, cei) =>
                  cell.text != null && cell.column == null ? (
                    <span key={cei} className="inline-flex items-center gap-1">
                      <input
                        value={cell.text}
                        maxLength={120}
                        placeholder="text"
                        onChange={(e) => setText(ri, cei, e.target.value)}
                        aria-label="Fixed text"
                        className="h-6 w-16 rounded-full border border-dashed border-border bg-control px-2 text-xs italic"
                      />
                      <button
                        type="button"
                        onClick={() => removeCell(ri, cei)}
                        aria-label="Remove cell"
                        className="text-muted-foreground hover:text-destructive"
                      >
                        ×
                      </button>
                    </span>
                  ) : (
                    <span
                      key={cei}
                      className="inline-flex items-center gap-1 rounded-full bg-card-solid px-2 py-0.5 text-xs"
                    >
                      {cell.column || "—"}
                      <button
                        type="button"
                        onClick={() => removeCell(ri, cei)}
                        aria-label={`Remove ${cell.column}`}
                        className="text-muted-foreground hover:text-destructive"
                      >
                        ×
                      </button>
                    </span>
                  ),
                )}
                {row.length < 6 ? (
                  <select
                    value=""
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v === "__text__") addCell(ri, { text: "" });
                      else if (v !== "") addCell(ri, { column: v });
                    }}
                    aria-label="Add a cell to this row"
                    className={cn(selectChevron, "h-6 rounded-full border border-border bg-control pr-7 pl-2 text-xs")}
                  >
                    <option value="">+ cell</option>
                    <option value="__text__">Fixed text…</option>
                    {names.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                ) : null}
                {rows.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => removeRow(ri)}
                    aria-label="Remove row"
                    className="ml-auto rounded-full px-2 py-0.5 text-[11px] text-muted-foreground hover:text-destructive"
                  >
                    Remove line
                  </button>
                ) : null}
              </div>
            ))}
            {rows.length < 6 ? (
              <button
                type="button"
                onClick={addRow}
                className="inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[11px] text-accent-ink hover:bg-card-solid"
              >
                <PlusIcon size={11} /> Add line below
              </button>
            ) : null}
          </div>
        );
      })}
      {value.length < 24 ? (
        <button
          type="button"
          onClick={addColumn}
          className="inline-flex w-fit items-center gap-1 rounded-full px-2 py-1 text-xs text-accent-ink hover:bg-control"
        >
          <PlusIcon size={12} /> New layout column
        </button>
      ) : null}
    </div>
  );
}

/** Mark result columns whose value is an image URL, so the table shows the image/icon instead of
 *  the raw link — including when the column sits inside a stacked or composite column. */
/** Pick result columns to tag for a special table rendering (image, badge, …). */
function ColumnTagEditor({
  columns,
  value,
  onChange,
  title,
  addLabel,
  emptyLabel,
}: {
  columns: ResultColumn[];
  value: string[];
  onChange: (value: string[]) => void;
  title: string;
  addLabel: string;
  emptyLabel: string;
}): ReactNode {
  const chosen = new Set(value);
  const available = columns.map((c) => c.name).filter((name) => !chosen.has(name));
  return (
    <div className="flex flex-col gap-2">
      <p className="px-1 text-xs font-medium text-muted-foreground">{title}</p>
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-control p-2">
        {value.map((name) => (
          <span
            key={name}
            className="inline-flex items-center gap-1 rounded-full bg-card-solid px-2 py-0.5 text-xs"
          >
            {name}
            <button
              type="button"
              onClick={() => onChange(value.filter((n) => n !== name))}
              aria-label={`Remove ${name}`}
              className="text-muted-foreground hover:text-destructive"
            >
              ×
            </button>
          </span>
        ))}
        {available.length > 0 ? (
          <select
            value=""
            onChange={(e) => {
              if (e.target.value !== "") onChange([...value, e.target.value]);
            }}
            aria-label={addLabel}
            className={cn(
              selectChevron,
              "h-7 rounded-full border border-border bg-card-solid pr-7 pl-2 text-xs",
            )}
          >
            <option value="">{addLabel}</option>
            {available.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        ) : value.length === 0 ? (
          <span className="px-1 text-xs text-muted-foreground">{emptyLabel}</span>
        ) : null}
      </div>
    </div>
  );
}

const DETAIL_VAR = /\{\{\s*(?!snippet:)([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g;
const FIELD_TYPES = ["text", "code", "image", "pdf", "link"] as const;
const EMPTY_ROW_DETAIL: RowDetail = {
  enabled: false,
  title: "",
  source_id: null,
  query: "",
  param_columns: {},
  fields: [],
};

function varsInQuery(sql: string): string[] {
  const seen = new Set<string>();
  for (const m of sql.matchAll(DETAIL_VAR)) if (m[1]) seen.add(m[1]);
  return [...seen];
}

/** Configure the click-through detail modal: a query run with the clicked row's values, shown as
 *  labelled, typed fields. */
function RowDetailEditor({
  columns,
  value,
  onChange,
}: {
  columns: ResultColumn[];
  value: RowDetail;
  onChange: (value: RowDetail) => void;
}): ReactNode {
  const names = columns.map((c) => c.name);
  const set = (patch: Partial<RowDetail>): void => onChange({ ...value, ...patch });
  const vars = varsInQuery(value.query ?? "");
  const mappings = value.param_columns ?? {};
  const fields = value.fields ?? [];

  const setMapping = (name: string, column: string): void =>
    set({ param_columns: { ...mappings, [name]: column } });
  const addField = (): void =>
    set({ fields: [...fields, { column: names[0] ?? "", label: "", type: "text" }] });
  const editField = (i: number, patch: Partial<DetailField>): void =>
    set({ fields: fields.map((f, j) => (j === i ? { ...f, ...patch } : f)) });
  const removeField = (i: number): void => set({ fields: fields.filter((_, j) => j !== i) });

  return (
    <div className="flex flex-col gap-2">
      <label className="flex cursor-pointer items-center gap-2 px-1 text-xs font-medium text-muted-foreground">
        <input
          type="checkbox"
          checked={value.enabled ?? false}
          onChange={(e) => set({ enabled: e.target.checked })}
          className="size-3.5 accent-[var(--accent)]"
        />
        Row detail modal — click a row to open a parameterised detail query
      </label>
      {value.enabled ? (
        <div className="flex flex-col gap-3 rounded-2xl bg-control p-3">
          <Field label="Modal title">
            <Input
              value={value.title ?? ""}
              maxLength={160}
              placeholder="e.g. Staff member details"
              onChange={(e) => set({ title: e.target.value })}
            />
          </Field>
          <Field label="Detail query" hint="Use {{variable}} placeholders filled from the clicked row.">
            <textarea
              value={value.query ?? ""}
              onChange={(e) => set({ query: e.target.value })}
              placeholder={"select * from accounts_staffusers where id = {{id}}"}
              rows={4}
              className="w-full resize-y rounded-2xl border border-border bg-card-solid p-3 font-mono text-xs"
            />
          </Field>
          {vars.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              <p className="px-1 text-xs font-medium text-muted-foreground">
                Fill each variable from the clicked row
              </p>
              {vars.map((name) => (
                <div key={name} className="flex items-center gap-2">
                  <span className="w-28 shrink-0 truncate font-mono text-xs text-accent-ink">
                    {`{{${name}}}`}
                  </span>
                  <select
                    value={mappings[name] ?? ""}
                    onChange={(e) => setMapping(name, e.target.value)}
                    aria-label={`Column for ${name}`}
                    className={cn(
                      selectChevron,
                      "h-8 flex-1 rounded-full border border-border bg-card-solid pr-7 pl-3 text-xs",
                    )}
                  >
                    <option value="">Pick a column…</option>
                    {names.map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          ) : null}
          <div className="flex flex-col gap-1.5">
            <p className="px-1 text-xs font-medium text-muted-foreground">
              Fields to show (optional — leave empty to show every returned column)
            </p>
            {fields.map((f, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <input
                  value={f.column}
                  placeholder="column"
                  onChange={(e) => editField(i, { column: e.target.value })}
                  aria-label="Detail column"
                  className="h-8 w-28 rounded-full border border-border bg-card-solid px-3 text-xs"
                />
                <input
                  value={f.label ?? ""}
                  placeholder="label (optional)"
                  onChange={(e) => editField(i, { label: e.target.value })}
                  aria-label="Field label"
                  className="h-8 flex-1 rounded-full border border-border bg-card-solid px-3 text-xs"
                />
                <select
                  value={f.type}
                  onChange={(e) =>
                    editField(i, { type: e.target.value as DetailField["type"] })
                  }
                  aria-label="Field type"
                  className={cn(
                    selectChevron,
                    "h-8 rounded-full border border-border bg-card-solid pr-7 pl-3 text-xs",
                  )}
                >
                  {FIELD_TYPES.map((tp) => (
                    <option key={tp} value={tp}>
                      {tp}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => removeField(i)}
                  aria-label="Remove field"
                  className="shrink-0 rounded-full px-1.5 text-muted-foreground hover:text-destructive"
                >
                  ×
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={addField}
              className="inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-xs text-accent-ink hover:bg-card-solid"
            >
              <PlusIcon size={12} /> Add field
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Conditional formatting: colour rows / cells (tables) or the card / chart background when a
 *  column value matches a rule. */
function ConditionalRulesEditor({
  columns,
  value,
  onChange,
  showTarget,
}: {
  columns: ResultColumn[];
  value: ConditionalRule[];
  onChange: (value: ConditionalRule[]) => void;
  showTarget: boolean;
}): ReactNode {
  const names = columns.map((c) => c.name);
  const edit = (i: number, patch: Partial<ConditionalRule>): void =>
    onChange(value.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const add = (): void =>
    onChange([
      ...value,
      { column: names[0] ?? "", op: "eq", value: "", style: "warning", target: "row" },
    ]);
  const pill = "h-8 rounded-full border border-border bg-card-solid px-3 text-xs";

  return (
    <div className="flex flex-col gap-2">
      <p className="px-1 text-xs font-medium text-muted-foreground">
        Conditional formatting — colour by value
      </p>
      {value.map((rule, i) => {
        const needsValue = rule.op !== "empty" && rule.op !== "not_empty";
        return (
          <div key={i} className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-control p-2">
            <select
              value={rule.column}
              onChange={(e) => edit(i, { column: e.target.value })}
              aria-label="Rule column"
              className={cn(selectChevron, pill, "pr-7")}
            >
              {names.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <select
              value={rule.op}
              onChange={(e) => edit(i, { op: e.target.value as ConditionalRule["op"] })}
              aria-label="Rule operator"
              className={cn(selectChevron, pill, "pr-7")}
            >
              {CF_OPS.map((op) => (
                <option key={op} value={op}>
                  {CF_OP_LABEL[op]}
                </option>
              ))}
            </select>
            {needsValue ? (
              <input
                value={rule.value ?? ""}
                placeholder="value"
                onChange={(e) => edit(i, { value: e.target.value })}
                aria-label="Rule value"
                className={cn(pill, "w-24")}
              />
            ) : null}
            <select
              value={rule.style}
              onChange={(e) => edit(i, { style: e.target.value as ConditionalRule["style"] })}
              aria-label="Rule style"
              className={cn(selectChevron, pill, "pr-7")}
            >
              {CF_STYLES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            {showTarget ? (
              <select
                value={rule.target}
                onChange={(e) => edit(i, { target: e.target.value as ConditionalRule["target"] })}
                aria-label="Apply to"
                className={cn(selectChevron, pill, "pr-7")}
              >
                <option value="row">whole row</option>
                <option value="cell">this cell</option>
              </select>
            ) : null}
            <button
              type="button"
              onClick={() => onChange(value.filter((_, j) => j !== i))}
              aria-label="Remove rule"
              className="ml-auto shrink-0 rounded-full px-1.5 text-muted-foreground hover:text-destructive"
            >
              ×
            </button>
          </div>
        );
      })}
      <button
        type="button"
        onClick={add}
        className="inline-flex w-fit items-center gap-1 rounded-full px-2 py-1 text-xs text-accent-ink hover:bg-control"
      >
        <PlusIcon size={12} /> Add rule
      </button>
    </div>
  );
}

/** Which columns go where. Empty choices fall back to sensible defaults (shown as "Auto"). */
export function VisualisationSettings({
  columns,
  value,
  onChange,
}: {
  columns: ResultColumn[];
  value: Visualisation;
  onChange: (value: Visualisation) => void;
}): ReactNode {
  const set = (patch: Partial<Visualisation>): void => onChange({ ...value, ...patch });
  const numeric = columns.filter(isNumericColumn);
  const auto = resolveAxes(columns, value);
  const autoX = columns[auto.x]?.name;
  const chosenY = value.y ?? [];
  const cartesian = value.type === "line" || value.type === "area" || value.type === "bar";

  if (value.type === "table") {
    return (
      <div className="flex flex-col gap-4">
        <label className="flex cursor-pointer items-center gap-2 px-1 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={value.stack_labels ?? true}
            onChange={(e) => set({ stack_labels: e.target.checked })}
            className="size-3.5 accent-[var(--accent)]"
          />
          Show column names inside stacked &amp; custom columns
        </label>
        <ColumnGroupsEditor
          columns={columns}
          groups={value.column_groups ?? []}
          onChange={(column_groups) => set({ column_groups })}
        />
        <CompositeColumnsEditor
          columns={columns}
          value={value.composite_columns ?? []}
          onChange={(composite_columns) => set({ composite_columns })}
        />
        <ColumnTagEditor
          columns={columns}
          value={value.image_columns ?? []}
          onChange={(image_columns) => set({ image_columns })}
          title="Image columns — show the value as an image from its URL"
          addLabel="+ image column"
          emptyLabel="No columns to show as images."
        />
        <ColumnTagEditor
          columns={columns}
          value={value.badge_columns ?? []}
          onChange={(badge_columns) => set({ badge_columns })}
          title="Badge columns — show the value as a pill / badge"
          addLabel="+ badge column"
          emptyLabel="No columns to show as badges."
        />
        <ColumnTagEditor
          columns={columns}
          value={value.copy_columns ?? []}
          onChange={(copy_columns) => set({ copy_columns })}
          title="Copy columns — hover to copy or view full value"
          addLabel="+ copy column"
          emptyLabel="No columns with copy / view-details."
        />
        <RowDetailEditor
          columns={columns}
          value={value.row_detail ?? EMPTY_ROW_DETAIL}
          onChange={(row_detail) => set({ row_detail })}
        />
        <ConditionalRulesEditor
          columns={columns}
          value={value.conditional_rules ?? []}
          onChange={(conditional_rules) => set({ conditional_rules })}
          showTarget
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
    <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-6">
      {value.type !== "stat" ? (
        <Field label={value.type === "pie" ? "Slices from" : "X axis"}>
          <Select value={value.x ?? ""} onChange={(e) => set({ x: e.target.value || null })}>
            <option value="">Auto{autoX !== undefined ? ` (${autoX})` : ""}</option>
            {columns.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      <Field label={value.type === "stat" ? "Value" : value.type === "pie" ? "Size by" : "Y axis"}>
        <Select
          value={chosenY[0] ?? ""}
          onChange={(e) => set({ y: e.target.value === "" ? [] : [e.target.value] })}
        >
          <option value="">
            Auto{value.type === "stat" || value.type === "pie" ? "" : " (all numbers)"}
          </option>
          {numeric.map((c) => (
            <option key={c.name} value={c.name}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
      {cartesian ? (
        <Field label="Split into series by">
          <Select value={value.series ?? ""} onChange={(e) => set({ series: e.target.value || null })}>
            <option value="">None</option>
            {columns
              .filter((c) => !isNumericColumn(c))
              .map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
          </Select>
        </Field>
      ) : null}
      {value.type === "bar" || value.type === "area" ? (
        <Field label="Stacking">
          <Select
            value={value.stacked ? "stacked" : "side"}
            onChange={(e) => set({ stacked: e.target.value === "stacked" })}
          >
            <option value="side">{value.type === "bar" ? "Side by side" : "Overlapping"}</option>
            <option value="stacked">Stacked</option>
          </Select>
        </Field>
      ) : null}
      <Field label="Unit">
        <Input
          value={value.unit ?? ""}
          maxLength={16}
          placeholder="e.g. ms, %, ₹"
          onChange={(e) => set({ unit: e.target.value || null })}
        />
      </Field>
      <Field label="Decimals">
        <Select
          value={value.decimals === null || value.decimals === undefined ? "" : String(value.decimals)}
          onChange={(e) => set({ decimals: e.target.value === "" ? null : Number(e.target.value) })}
        >
          <option value="">Auto</option>
          {[0, 1, 2, 3].map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </Select>
      </Field>
    </div>
      <ConditionalRulesEditor
        columns={columns}
        value={value.conditional_rules ?? []}
        onChange={(conditional_rules) => set({ conditional_rules })}
        showTarget={false}
      />
    </div>
  );
}
