import type { ReactNode } from "react";

import { accentVars } from "@/lib/theme/accent";

const declarations = (vars: Record<string, string>): string =>
  Object.entries(vars)
    .map(([name, value]) => `${name}:${value};`)
    .join("");

/**
 * The workspace accent as CSS variables for light and dark mode. Every value is produced by
 * `accentVars` from parsed numbers, never copied from user input, so it is safe to inline.
 */
export function AccentStyle({ color }: { color: string | null | undefined }): ReactNode {
  const css = `:root{${declarations(accentVars(color, "light"))}}:root.dark{${declarations(accentVars(color, "dark"))}}`;
  return <style>{css}</style>;
}
