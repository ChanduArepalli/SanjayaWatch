import type { Cell, ConditionalRule, ResultColumn } from "@/lib/api/types";

/** Preset style → the CSS class that tints the row/cell/background (defined in globals.css). */
export const CF_CLASS: Record<string, string> = {
  neutral: "cf-neutral",
  info: "cf-info",
  success: "cf-success",
  warning: "cf-warning",
  danger: "cf-danger",
};

export const CF_STYLES = ["neutral", "info", "success", "warning", "danger"] as const;
export const CF_OPS = [
  "eq",
  "ne",
  "gt",
  "gte",
  "lt",
  "lte",
  "contains",
  "empty",
  "not_empty",
] as const;

/** Human labels for the operators, for the editor dropdown. */
export const CF_OP_LABEL: Record<string, string> = {
  eq: "equals",
  ne: "is not",
  gt: ">",
  gte: "≥",
  lt: "<",
  lte: "≤",
  contains: "contains",
  empty: "is empty",
  not_empty: "is not empty",
};

function asNumber(value: Cell): number | null {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim() !== "" && !Number.isNaN(Number(value))) {
    return Number(value);
  }
  return null;
}

/** Does a single rule match the given cell value? */
export function matches(rule: ConditionalRule, cell: Cell): boolean {
  const empty = cell === null || cell === undefined || cell === "";
  if (rule.op === "empty") return empty;
  if (rule.op === "not_empty") return !empty;
  if (empty) return false;
  const target = rule.value ?? "";
  if (rule.op === "contains") return String(cell).toLowerCase().includes(target.toLowerCase());
  if (rule.op === "eq") return String(cell) === target;
  if (rule.op === "ne") return String(cell) !== target;
  // numeric comparisons fall back to string compare when either side isn't a number
  const a = asNumber(cell);
  const b = asNumber(target);
  if (a !== null && b !== null) {
    if (rule.op === "gt") return a > b;
    if (rule.op === "gte") return a >= b;
    if (rule.op === "lt") return a < b;
    if (rule.op === "lte") return a <= b;
  }
  const sa = String(cell);
  if (rule.op === "gt") return sa > target;
  if (rule.op === "gte") return sa >= target;
  if (rule.op === "lt") return sa < target;
  if (rule.op === "lte") return sa <= target;
  return false;
}

/** The CSS class for a whole row: the first matching row-target rule wins (empty string if none). */
export function rowClass(
  row: Cell[],
  indexByName: Map<string, number>,
  rules: ConditionalRule[],
): string {
  for (const rule of rules) {
    if (rule.target !== "row") continue;
    const i = indexByName.get(rule.column);
    if (i !== undefined && matches(rule, row[i] ?? null)) return CF_CLASS[rule.style] ?? "";
  }
  return "";
}

/** The CSS class for one cell: the first matching cell-target rule on that column wins. */
export function cellClass(
  columnName: string,
  row: Cell[],
  index: number,
  rules: ConditionalRule[],
): string {
  for (const rule of rules) {
    if (rule.target !== "cell" || rule.column !== columnName) continue;
    if (matches(rule, row[index] ?? null)) return CF_CLASS[rule.style] ?? "";
  }
  return "";
}

/** The background class for a card/chart: the first matching row-target rule against the first
 *  row (charts/cards have no row granularity). */
export function containerClass(
  columns: ResultColumn[],
  rows: Cell[][],
  rules: ConditionalRule[],
): string {
  const first = rows[0];
  if (first === undefined) return "";
  const indexByName = new Map(columns.map((c, i) => [c.name, i]));
  return rowClass(first, indexByName, rules);
}
