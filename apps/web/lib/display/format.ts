import dayjs from "dayjs";
import timezone from "dayjs/plugin/timezone";
import utc from "dayjs/plugin/utc";

import { formatNumber as formatNumberBase } from "@/lib/charts/shape";

import type { DateStyle, Effective, TimeStyle } from "./settings";

dayjs.extend(utc);
dayjs.extend(timezone);

const DATE_TOKENS: Record<DateStyle, string> = {
  iso: "YYYY-MM-DD",
  medium: "D MMM YYYY",
  us: "MM/DD/YYYY",
  eu: "DD/MM/YYYY",
};
const TIME_TOKENS: Record<TimeStyle, string> = { "24h": "HH:mm:ss", "12h": "h:mm:ss A" };
const SHORT_TIME: Record<TimeStyle, string> = { "24h": "HH:mm", "12h": "h:mm A" };

/** Formatters bound to one set of effective settings; built once and shared through context. */
export type Formatters = {
  settings: Effective;
  number: (value: number, decimals?: number | null) => string;
  ticks: (ticks: number[]) => string[];
  /** A table cell for a date or timestamp column. */
  cell: (iso: string, columnType: string) => string;
  /** A point in time for a tooltip: date + short time. */
  timestamp: (msOrIso: number | string) => string;
  /** A compact axis tick, sized to the axis span (ms). */
  timeTick: (ms: number, spanMs: number) => string;
  /** A clock for "Updated 14:05:09". */
  clock: (msOrIso: number | string) => string;
};

export function makeFormatters(settings: Effective): Formatters {
  const zone = settings.timezone ?? dayjs.tz.guess();
  const at = (value: number | string): dayjs.Dayjs => dayjs(value).tz(zone);
  const date = DATE_TOKENS[settings.date_style];
  const time = TIME_TOKENS[settings.time_style];
  const shortTime = SHORT_TIME[settings.time_style];

  return {
    settings,
    number: (value, decimals) => formatNumberBase(value, decimals, settings.number_locale),
    ticks: (ticks) => formatTicksLocale(ticks, settings.number_locale),
    cell: (iso, columnType) => {
      const value = at(iso);
      if (!value.isValid()) return iso;
      return columnType === "date" ? value.format(date) : value.format(`${date}, ${time}`);
    },
    timestamp: (value) => at(value).format(`${date}, ${shortTime}`),
    timeTick: (ms, spanMs) => {
      const value = at(ms);
      if (spanMs < 2 * 24 * 3600 * 1000) return value.format(shortTime);
      if (spanMs < 300 * 24 * 3600 * 1000) return value.format("D MMM");
      return value.format("MMM YYYY");
    },
    clock: (value) => at(value).format(time),
  };
}

// Re-implemented here (not imported) so the chart's tick labels follow the chosen region too.
function formatTicksLocale(ticks: number[], locale: string): string[] {
  const step = ticks.length > 1 ? Math.abs((ticks[1] ?? 0) - (ticks[0] ?? 0)) : 1;
  const largest = Math.max(...ticks.map(Math.abs));
  if (largest >= 1e4) return ticks.map((tick) => formatNumberBase(tick, undefined, locale));
  const decimals = step >= 1 || step === 0 ? 0 : Math.min(6, Math.ceil(-Math.log10(step) - 1e-9));
  return ticks.map((tick) =>
    formatNumberBase(tick, Number.isInteger(step * 10 ** decimals) ? decimals : decimals + 1, locale),
  );
}
