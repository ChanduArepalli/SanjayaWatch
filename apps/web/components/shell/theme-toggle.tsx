"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";

import { MonitorIcon, MoonIcon, SunIcon } from "@/components/ui/icons";

export type ThemeMode = "light" | "dark" | "system";
const KEY = "sanjayawatch.theme";

export function applyMode(mode: ThemeMode): void {
  const dark =
    mode === "dark" || (mode === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

export function storedMode(): ThemeMode {
  try {
    const value = window.localStorage.getItem(KEY);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

const NEXT: Record<ThemeMode, ThemeMode> = { system: "light", light: "dark", dark: "system" };
const LABEL: Record<ThemeMode, string> = {
  system: "Theme: follow system",
  light: "Theme: light",
  dark: "Theme: dark",
};

/** Round icon button cycling system → light → dark. Kept in this browser only. */
export function ThemeToggle({ forced }: { forced?: "light" | "dark" | null }): ReactNode {
  const [mode, setMode] = useState<ThemeMode>(() => (typeof window === "undefined" ? "system" : storedMode()));

  useEffect(() => {
    if (forced !== undefined && forced !== null) {
      applyMode(forced);
      return () => applyMode(storedMode());
    }
    applyMode(mode);
    if (mode !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = (): void => applyMode("system");
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, [mode, forced]);

  const cycle = (): void => {
    const next = NEXT[mode];
    setMode(next);
    try {
      window.localStorage.setItem(KEY, next);
    } catch {
      // Storage can be unavailable (private mode); the choice then lasts for this visit.
    }
  };

  const Icon = mode === "light" ? SunIcon : mode === "dark" ? MoonIcon : MonitorIcon;
  return (
    <button
      type="button"
      onClick={cycle}
      aria-label={LABEL[mode]}
      title={LABEL[mode]}
      suppressHydrationWarning
      className="glass flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:brightness-105"
    >
      <Icon size={18} />
    </button>
  );
}

/** Runs before paint so a dark-mode user never sees a light flash. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${KEY}"),h=location.hash;if(/theme=(dark|night)/.test(h)||(!/theme=light/.test(h)&&(t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches))))document.documentElement.classList.add("dark")}catch(e){}`;
