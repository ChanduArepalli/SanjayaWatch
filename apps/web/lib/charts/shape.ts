/**
 * Turns a query result plus its visualisation settings into chart-ready series. Pure functions,
 * independent of the chart library, so the rules are tested once and survive a library swap.
 */

import { parseTime } from "@/lib/dates";
import type { Cell, ResultColumn, Visualisation } from "@/lib/api/types";

/** Categorical slots in fixed order; a 9th series folds into "Other". */
export const MAX_SERIES = 8;
export const OTHER_SERIES = "Other";

const NUMERIC_TYPES = new Set([
  "int2",
  "int4",
  "int8",
  "float4",
  "float8",
  "numeric",
  "money",
  "oid",
  "interval",
]);
const TIME_TYPES = new Set(["date", "timestamp", "timestamptz"]);

export type XKind = "time" | "number" | "category";
export type Point = { x: number | string; y: number | null };
export type Series = { name: string; slot: number; points: Point[] };
export type ChartData = { xKind: XKind; xLabel: string; series: Series[] };

export function isNumericColumn(column: ResultColumn): boolean {
  return NUMERIC_TYPES.has(column.type);
}

export function isTimeColumn(column: ResultColumn): boolean {
  return TIME_TYPES.has(column.type);
}

function toNumber(cell: Cell | undefined): number | null {
  if (typeof cell === "number") {
    return Number.isFinite(cell) ? cell : null;
  }
  if (typeof cell === "string" && cell.trim() !== "") {
    const parsed = Number(cell);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function columnIndex(columns: ResultColumn[], name: string | null | undefined): number {
  return name === null || name === undefined ? -1 : columns.findIndex((c) => c.name === name);
}

/** Fill in x and y when the saved settings leave them out: first time/text column as x,
 *  every numeric column after it as y. */
export function resolveAxes(
  columns: ResultColumn[],
  visualisation: Visualisation,
): { x: number; y: number[]; series: number } {
  let x = columnIndex(columns, visualisation.x);
  if (x === -1) {
    x = columns.findIndex((c) => isTimeColumn(c));
  }
  if (x === -1) {
    x = columns.findIndex((c) => !isNumericColumn(c));
  }
  if (x === -1 && columns.length > 1) {
    x = 0;
  }
  const series = columnIndex(columns, visualisation.series);
  let y = (visualisation.y ?? [])
    .map((name) => columnIndex(columns, name))
    .filter((i) => i !== -1);
  if (y.length === 0) {
    y = columns.flatMap((c, i) => (i !== x && i !== series && isNumericColumn(c) ? [i] : []));
  }
  return { x, y, series };
}

function xKindOf(column: ResultColumn | undefined, values: (Cell | undefined)[]): XKind {
  if (column === undefined) {
    return "category";
  }
  if (isTimeColumn(column)) {
    return "time";
  }
  if (
    column.type === "text" ||
    column.type === "varchar" ||
    values.every((v) => typeof v === "string" && parseTime(v) !== null)
  ) {
    return values.length > 0 && values.every((v) => typeof v === "string" && parseTime(v) !== null)
      ? "time"
      : "category";
  }
  return isNumericColumn(column) ? "number" : "category";
}

function xValue(cell: Cell | undefined, kind: XKind): number | string {
  if (kind === "time" && typeof cell === "string") {
    return parseTime(cell) ?? cell;
  }
  if (kind === "number") {
    return toNumber(cell) ?? String(cell);
  }
  return cell === null || cell === undefined ? "(empty)" : String(cell);
}

const byName = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

/** Keep the largest MAX_SERIES-1 series by total and sum the rest into "Other". Slots are
 *  assigned in a stable order (column order, or name order for split series), so a series keeps
 *  its colour when values shift between refreshes. */
function foldSeries(series: Series[]): Series[] {
  if (series.length <= MAX_SERIES) {
    return series.map((s, i) => ({ ...s, slot: i + 1 }));
  }
  const total = (s: Series): number => s.points.reduce((sum, p) => sum + (p.y ?? 0), 0);
  const ranked = [...series].sort((a, b) => total(b) - total(a));
  const keep = new Set(ranked.slice(0, MAX_SERIES - 1).map((s) => s.name));
  const kept = series.filter((s) => keep.has(s.name));
  const other = new Map<string, Point>();
  for (const s of series.filter((item) => !keep.has(item.name))) {
    for (const p of s.points) {
      const key = String(p.x);
      const current = other.get(key);
      other.set(key, { x: p.x, y: (current?.y ?? 0) + (p.y ?? 0) });
    }
  }
  return [
    ...kept.map((s, i) => ({ ...s, slot: i + 1 })),
    { name: OTHER_SERIES, slot: MAX_SERIES, points: [...other.values()] },
  ];
}

export function toChartData(
  columns: ResultColumn[],
  rows: Cell[][],
  visualisation: Visualisation,
): ChartData | null {
  const axes = resolveAxes(columns, visualisation);
  if (axes.x === -1 || axes.y.length === 0) {
    return null;
  }
  const xColumn = columns[axes.x];
  const xKind = xKindOf(
    xColumn,
    rows.map((r) => r[axes.x]),
  );
  let series: Series[];
  const firstY = axes.y[0];
  if (axes.series !== -1 && firstY !== undefined) {
    const groups = new Map<string, Point[]>();
    for (const row of rows) {
      const name = String(row[axes.series] ?? "(empty)");
      const points = groups.get(name) ?? [];
      points.push({ x: xValue(row[axes.x], xKind), y: toNumber(row[firstY]) });
      groups.set(name, points);
    }
    series = [...groups.entries()]
      .map(([name, points]) => ({ name, slot: 0, points }))
      .sort((a, b) => byName.compare(a.name, b.name));
  } else {
    series = axes.y.map((index) => ({
      name: columns[index]?.name ?? `column ${index + 1}`,
      slot: 0,
      points: rows.map((row) => ({ x: xValue(row[axes.x], xKind), y: toNumber(row[index]) })),
    }));
  }
  if (xKind !== "category") {
    for (const s of series) {
      s.points.sort((a, b) => Number(a.x) - Number(b.x));
    }
  }
  return { xKind, xLabel: xColumn?.name ?? "", series: foldSeries(series) };
}

/** The single value a stat card shows: first numeric cell of the last row, with the previous
 *  row's value for the trend. */
export function toStat(
  columns: ResultColumn[],
  rows: Cell[][],
  visualisation: Visualisation,
): { label: string; value: number | null; previous: number | null } | null {
  const named = columnIndex(columns, visualisation.y?.[0]);
  const index = named !== -1 ? named : columns.findIndex((c) => isNumericColumn(c));
  if (index === -1 || rows.length === 0) {
    return null;
  }
  const last = rows[rows.length - 1];
  const previous = rows.length > 1 ? rows[rows.length - 2] : undefined;
  return {
    label: columns[index]?.name ?? "",
    value: toNumber(last?.[index]),
    previous: previous === undefined ? null : toNumber(previous[index]),
  };
}

/** "Nice" axis ticks covering [min, max]. */
export function niceTicks(min: number, max: number, count = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return [0];
  }
  if (min === max) {
    const pad = min === 0 ? 1 : Math.abs(min) * 0.1;
    return niceTicks(min - pad, max + pad, count);
  }
  const rough = (max - min) / count;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = ([1, 2, 2.5, 5, 10].find((m) => m * magnitude >= rough) ?? 10) * magnitude;
  const start = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let value = start; value <= max + step * 0.5; value += step) {
    ticks.push(Number(value.toFixed(10)));
  }
  return ticks;
}

function trim(value: number): string {
  return Number(value.toFixed(1)).toString();
}

export function formatNumber(
  value: number,
  decimals?: number | null,
  locale = "en-IN",
): string {
  const digits = decimals ?? (Math.abs(value) >= 100 || Number.isInteger(value) ? 0 : 2);
  const abs = Math.abs(value);
  if (decimals === undefined || decimals === null) {
    if (abs >= 1e9) return `${trim(value / 1e9)}B`;
    if (abs >= 1e6) return `${trim(value / 1e6)}M`;
    if (abs >= 1e4) return `${trim(value / 1e3)}K`;
  }
  return value.toLocaleString(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

const CURRENCY_PREFIX = /^(₹|\$|€|£|¥|Rs\.?|US\$)$/;

export function withUnit(text: string, unit: string | null | undefined): string {
  if (unit === null || unit === undefined || unit === "") {
    return text;
  }
  if (CURRENCY_PREFIX.test(unit)) {
    return text.startsWith("-") ? `-${unit}${text.slice(1)}` : `${unit}${text}`;
  }
  return unit === "%" || unit.length <= 1 ? `${text}${unit}` : `${text} ${unit}`;
}

/** Axis tick labels: compact past 10,000, otherwise only as many decimals as the step needs. */
export function formatTicks(ticks: number[], locale = "en-IN"): string[] {
  const step = ticks.length > 1 ? Math.abs((ticks[1] ?? 0) - (ticks[0] ?? 0)) : 1;
  const largest = Math.max(...ticks.map(Math.abs));
  if (largest >= 1e4) {
    return ticks.map((tick) => formatNumber(tick, undefined, locale));
  }
  const decimals = step >= 1 || step === 0 ? 0 : Math.min(6, Math.ceil(-Math.log10(step) - 1e-9));
  return ticks.map((tick) =>
    formatNumber(tick, Number.isInteger(step * 10 ** decimals) ? decimals : decimals + 1, locale),
  );
}
