"use client";

import { createContext, useContext, useMemo } from "react";
import type { ReactNode } from "react";

import { makeFormatters } from "./format";
import type { Formatters } from "./format";
import { DEFAULTS, resolveDisplay } from "./settings";
import type { DisplaySettings } from "./settings";

const DisplayContext = createContext<Formatters | null>(null);

export function DisplayProvider({
  workspace,
  environment,
  children,
}: {
  workspace: DisplaySettings | null | undefined;
  environment: DisplaySettings | null | undefined;
  children: ReactNode;
}): ReactNode {
  const formatters = useMemo(
    () => makeFormatters(resolveDisplay(workspace, environment)),
    [workspace, environment],
  );
  return <DisplayContext.Provider value={formatters}>{children}</DisplayContext.Provider>;
}

/** Formatters for the current workspace + environment. Falls back to defaults outside a provider. */
export function useDisplay(): Formatters {
  const context = useContext(DisplayContext);
  return useMemo(() => context ?? makeFormatters(DEFAULTS), [context]);
}
