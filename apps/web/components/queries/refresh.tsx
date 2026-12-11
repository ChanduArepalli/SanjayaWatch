"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";

import { Select } from "@/components/ui/field";
import { RefreshIcon } from "@/components/ui/icons";
import { useDisplay } from "@/lib/display/context";
import { t } from "@/lib/i18n/en";
import dayjs from "dayjs";

export const REFRESH_OPTIONS = [5, 10, 15, 30, 60, 300, 900, 3600] as const;

/** Dashboard-wide pause for live refresh. */
const LiveContext = createContext<{ live: boolean; setLive: (live: boolean) => void }>({
  live: true,
  setLive: () => undefined,
});

export function LiveProvider({ children }: { children: ReactNode }): ReactNode {
  const [live, setLive] = useState(true);
  return <LiveContext.Provider value={{ live, setLive }}>{children}</LiveContext.Provider>;
}

export function useLive(): { live: boolean; setLive: (live: boolean) => void } {
  return useContext(LiveContext);
}

export function RefreshSelect({
  value,
  onChange,
  id,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  id?: string;
}): ReactNode {
  return (
    <Select
      id={id}
      value={value === null ? "" : String(value)}
      onChange={(event) => onChange(event.target.value === "" ? null : Number(event.target.value))}
      className="w-36"
      aria-label={t.refresh.label}
    >
      <option value="">{t.refresh.label}: {t.refresh.off}</option>
      {REFRESH_OPTIONS.map((seconds) => (
        <option key={seconds} value={seconds}>
          {t.refresh.every(seconds)}
        </option>
      ))}
    </Select>
  );
}

function useSecondTick(enabled: boolean): number {
  const [now, setNow] = useState(() => dayjs().valueOf());
  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(() => setNow(dayjs().valueOf()), 1000);
    return () => clearInterval(timer);
  }, [enabled]);
  return now;
}

/**
 * "Updated 14:02:31" plus a ring that empties until the next automatic refresh. The button runs
 * the query now.
 */
export function RefreshStatus({
  refreshSeconds,
  updatedAt,
  fetching,
  live,
  onRefresh,
}: {
  refreshSeconds: number | null;
  updatedAt: number;
  fetching: boolean;
  live: boolean;
  onRefresh: () => void;
}): ReactNode {
  const d = useDisplay();
  const running = live && refreshSeconds !== null && updatedAt > 0;
  const now = useSecondTick(running);
  const elapsed = Math.max(0, (now - updatedAt) / 1000);
  const remaining = refreshSeconds === null ? 0 : Math.max(0, refreshSeconds - elapsed);
  const fraction = refreshSeconds === null ? 0 : remaining / refreshSeconds;
  const circumference = 2 * Math.PI * 6;

  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      {running ? (
        <span
          className="flex items-center gap-1"
          title={`${t.refresh.every(refreshSeconds ?? 0)} · next in ${Math.ceil(remaining)}s`}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="8" cy="8" r="6" fill="none" stroke="var(--border)" strokeWidth="2" />
            <circle
              cx="8"
              cy="8"
              r="6"
              fill="none"
              stroke="var(--primary)"
              strokeWidth="2"
              strokeDasharray={circumference}
              strokeDashoffset={circumference * (1 - fraction)}
              transform="rotate(-90 8 8)"
              strokeLinecap="round"
            />
          </svg>
          <span className="tabular-nums">{Math.ceil(remaining)}s</span>
        </span>
      ) : null}
      {updatedAt > 0 ? (
        <span className="hidden tabular-nums @xs:inline">
          {t.refresh.updated(d.clock(updatedAt))}
        </span>
      ) : null}
      <button
        type="button"
        onClick={onRefresh}
        className="rounded p-1 hover:bg-muted hover:text-foreground"
        aria-label="Refresh now"
        title="Refresh now"
      >
        <RefreshIcon size={14} className={fetching ? "animate-spin" : ""} />
      </button>
    </div>
  );
}
