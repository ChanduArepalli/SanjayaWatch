import type { ReactNode } from "react";

import { SeriesKey } from "./legend";

export type TooltipRow = { name: string; slot: number; value: string };

/** One tooltip lists every series at the hovered position. Values lead, names follow. */
export function ChartTooltip({
  title,
  rows,
  left,
  top,
  alignRight,
  mark,
}: {
  title: string;
  rows: TooltipRow[];
  left: number;
  top: number;
  alignRight: boolean;
  mark: "line" | "rect";
}): ReactNode {
  return (
    <div
      role="tooltip"
      className="glass-strong pointer-events-none absolute z-10 max-w-64 min-w-36 rounded-2xl px-3.5 py-2.5 text-xs"
      style={{
        left,
        top,
        transform: alignRight ? "translateX(calc(-100% - 12px))" : "translateX(12px)",
      }}
    >
      <p className="mb-1.5 text-muted-foreground">{title}</p>
      <ul className="flex flex-col gap-1">
        {rows.map((row) => (
          <li key={`${row.slot}-${row.name}`} className="flex items-center gap-2">
            <SeriesKey slot={row.slot} mark={mark} />
            <span className="font-semibold tabular-nums text-foreground">{row.value}</span>
            <span className="truncate text-muted-foreground">{row.name}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
