"use client";

import { useSyncExternalStore } from "react";

/**
 * Dashboard display options in the URL fragment, Metabase-style:
 * `#fullscreen&refresh=60&theme=dark`. The fragment never reaches the server.
 */
export type HashOptions = {
  fullscreen: boolean;
  refresh: number | null;
  theme: "light" | "dark" | null;
};

export function parseHash(hash: string): HashOptions {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const refresh = Number(params.get("refresh"));
  const theme = params.get("theme");
  return {
    fullscreen: params.has("fullscreen"),
    refresh: Number.isInteger(refresh) && refresh >= 5 && refresh <= 86_400 ? refresh : null,
    theme: theme === "dark" || theme === "night" ? "dark" : theme === "light" ? "light" : null,
  };
}

export function formatHash(options: HashOptions): string {
  const parts: string[] = [];
  if (options.fullscreen) parts.push("fullscreen");
  if (options.refresh !== null) parts.push(`refresh=${options.refresh}`);
  if (options.theme !== null) parts.push(`theme=${options.theme}`);
  return parts.length === 0 ? "" : `#${parts.join("&")}`;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

export function useHashOptions(): HashOptions {
  const hash = useSyncExternalStore(
    subscribe,
    () => window.location.hash,
    () => "",
  );
  return parseHash(hash);
}

export function setHashOptions(options: HashOptions): void {
  const next = formatHash(options);
  const url = `${window.location.pathname}${window.location.search}${next}`;
  window.history.replaceState(window.history.state, "", url);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}
