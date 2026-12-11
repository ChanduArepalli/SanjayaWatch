import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";

dayjs.extend(utc);

const ISO_DATE = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;

/** Milliseconds since epoch for an ISO date or timestamp, otherwise null. */
export function parseTime(value: string): number | null {
  if (!ISO_DATE.test(value)) {
    return null;
  }
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.valueOf() : null;
}

export function formatClock(iso: string): string {
  return dayjs(iso).format("HH:mm:ss");
}

/** A short label for a point in time, sized to the span of the axis it sits on. */
export function formatTimeTick(ms: number, spanMs: number): string {
  const value = dayjs(ms);
  if (spanMs < 2 * 24 * 3600 * 1000) {
    return value.format("HH:mm");
  }
  if (spanMs < 300 * 24 * 3600 * 1000) {
    return value.format("D MMM");
  }
  return value.format("MMM YYYY");
}

export function formatTimestamp(ms: number): string {
  return dayjs(ms).format("D MMM YYYY, HH:mm");
}

/** A timestamp or date cell in local time; the raw ISO value stays available as a title. */
export function formatCellTime(iso: string, type: string): string {
  const value = dayjs(iso);
  if (!value.isValid()) return iso;
  return type === "date" ? value.format("D MMM YYYY") : value.format("D MMM YYYY, HH:mm:ss");
}
