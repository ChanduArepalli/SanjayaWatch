/** All user-facing text. Components read from here so a translation is one new file. */

export const en = {
  app: { name: "SanjayaWatch", noAuthBanner: "No login yet — keep this instance on localhost or behind a VPN." },
  nav: {
    dashboards: "Dashboards",
    questions: "Saved queries",
    explore: "SQL explorer",
    connections: "Connections",
    logs: "Logs",
    guide: "Guide",
    environment: "Environment",
    workspace: "Workspace",
  },
  common: {
    save: "Save",
    cancel: "Cancel",
    create: "Create",
    delete: "Delete",
    add: "Add",
    retry: "Try again",
    loading: "Loading…",
    name: "Name",
    none: "None",
  },
  refresh: {
    label: "Refresh",
    off: "Off",
    every: (seconds: number): string =>
      seconds < 60 ? `Every ${seconds}s` : `Every ${Math.round(seconds / 60)} min`,
    updated: (time: string): string => `Updated ${time}`,
    paused: "Paused while this tab is hidden",
  },
  results: {
    rows: (count: number, truncated: boolean): string =>
      `${count.toLocaleString("en-IN")} row${count === 1 ? "" : "s"}${truncated ? " (limit reached)" : ""}`,
    duration: (ms: number): string => `${ms} ms`,
    empty: "The query returned no rows.",
    noChart: "Nothing to chart: the result needs a numeric column.",
    viewTable: "Table",
    viewChart: "Chart",
  },
} as const;

export const t = en;
