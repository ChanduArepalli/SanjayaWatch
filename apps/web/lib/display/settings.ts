import type { components } from "@/lib/api/schema";

/** Date / time / number display settings. Set per workspace, optionally overridden per
 *  environment. Every field may be null at a level, meaning "inherit from the level above". */
export type DisplaySettings = components["schemas"]["DisplaySettings"];
export type DateStyle = NonNullable<DisplaySettings["date_style"]>;
export type TimeStyle = NonNullable<DisplaySettings["time_style"]>;
export type NumberLocale = NonNullable<DisplaySettings["number_locale"]>;

export type Effective = {
  timezone: string | null;
  date_style: DateStyle;
  time_style: TimeStyle;
  number_locale: NumberLocale;
  row_limit: number;
  refresh_seconds: number;
};

export const DEFAULTS: Effective = {
  timezone: null, // the viewer's local zone
  date_style: "medium",
  time_style: "24h",
  number_locale: "en-IN",
  row_limit: 100,
  refresh_seconds: 30,
};

export const DATE_STYLE_LABELS: Record<DateStyle, string> = {
  iso: "2026-12-31 (ISO)",
  medium: "31 Dec 2026",
  us: "12/31/2026 (US)",
  eu: "31/12/2026 (EU)",
};

export const TIME_STYLE_LABELS: Record<TimeStyle, string> = {
  "24h": "14:05 (24-hour)",
  "12h": "2:05 PM (12-hour)",
};

export const REGION_LABELS: Record<NumberLocale, string> = {
  "en-IN": "India — 1,00,000.5",
  "en-US": "United States — 100,000.5",
  "en-GB": "United Kingdom — 100,000.5",
  "de-DE": "Germany — 100.000,5",
  "fr-FR": "France — 100 000,5",
  "ja-JP": "Japan — 100,000.5",
};

/** Common timezones offered in the picker; the field also accepts any IANA name. */
export const COMMON_TIMEZONES = [
  "UTC",
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Europe/London",
  "Europe/Berlin",
  "Europe/Paris",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Australia/Sydney",
];

function pick<K extends keyof Effective>(
  key: K,
  ...levels: (DisplaySettings | null | undefined)[]
): Effective[K] {
  for (const level of levels) {
    const value = level?.[key as keyof DisplaySettings];
    if (value !== null && value !== undefined) {
      return value as Effective[K];
    }
  }
  return DEFAULTS[key];
}

/** Merge environment over workspace over defaults into one concrete set of settings. */
export function resolveDisplay(
  workspace: DisplaySettings | null | undefined,
  environment: DisplaySettings | null | undefined,
): Effective {
  return {
    timezone: pick("timezone", environment, workspace),
    date_style: pick("date_style", environment, workspace),
    time_style: pick("time_style", environment, workspace),
    number_locale: pick("number_locale", environment, workspace),
    row_limit: pick("row_limit", environment, workspace),
    refresh_seconds: pick("refresh_seconds", environment, workspace),
  };
}
