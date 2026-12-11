import type { DashboardFilter } from "@/lib/api/types";

/** Relative time-range presets offered by a `time_range` filter. */
export const TIME_PRESETS = [
  { id: "1m", label: "Last 1 min", ms: 60_000 },
  { id: "5m", label: "Last 5 min", ms: 5 * 60_000 },
  { id: "30m", label: "Last 30 min", ms: 30 * 60_000 },
  { id: "1h", label: "Last 1 hour", ms: 60 * 60_000 },
  { id: "24h", label: "Last 24 hours", ms: 24 * 60 * 60_000 },
  { id: "month", label: "This month", ms: 0 },
] as const;

export type TimePresetId = (typeof TIME_PRESETS)[number]["id"];

/** A filter's current UI state. For a value filter, `value` holds the input/selection; for a
 *  time_range filter, `preset` (and `from`/`to` when the preset is "custom"). */
export type FilterState = { value?: string; preset?: TimePresetId | "custom"; from?: string; to?: string };

/** The [since, until] ISO timestamps a time-range state resolves to (until defaults to now). */
export function resolveTimeRange(state: FilterState, now = Date.now()): { since: string; until: string } {
  if (state.preset === "custom") {
    const since = state.from ? new Date(state.from).toISOString() : new Date(0).toISOString();
    const until = state.to ? new Date(state.to).toISOString() : new Date(now).toISOString();
    return { since, until };
  }
  if (state.preset === "month") {
    const d = new Date(now);
    const since = new Date(d.getFullYear(), d.getMonth(), 1).toISOString();
    return { since, until: new Date(now).toISOString() };
  }
  const preset = TIME_PRESETS.find((p) => p.id === state.preset) ?? TIME_PRESETS[3];
  return { since: new Date(now - preset.ms).toISOString(), until: new Date(now).toISOString() };
}

/** Turn every filter's current state into the variable values to send to each card's query. */
export function filterValues(
  filters: DashboardFilter[],
  states: Record<string, FilterState>,
): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const filter of filters) {
    const state = states[filter.id] ?? {};
    if (filter.type === "time_range") {
      // A time range always applies — untouched, it uses its default window (the control shows it).
      const preset = (state.preset ?? (filter.default as TimePresetId | undefined) ?? "1h") as
        | TimePresetId
        | "custom";
      const { since, until } = resolveTimeRange({ ...state, preset });
      out[filter.since_var] = since;
      out[filter.until_var] = until;
      continue;
    }
    const raw = state.value ?? filter.default ?? "";
    if (raw === "") continue;
    out[filter.id] = filter.type === "number" && !Number.isNaN(Number(raw)) ? Number(raw) : raw;
  }
  return out;
}

/** Apply a card's parameter mappings (filter-variable → question-variable) to a value map. */
export function mapForCard(
  values: Record<string, string | number>,
  mappings: Record<string, string> | undefined,
): Record<string, string | number> {
  if (!mappings || Object.keys(mappings).length === 0) return values;
  const out = { ...values };
  for (const [from, to] of Object.entries(mappings)) {
    if (from in values) out[to] = values[from] as string | number;
  }
  return out;
}
