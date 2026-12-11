import type { ReactNode } from "react";

export type LegendItem = { name: string; slot: number; extra?: string };

/** Legend keys mirror the mark: a short line for lines, a square for bars, areas and slices.
 *  Names use text colours; only the key carries the series colour. */
export function Legend({
  items,
  mark,
  className = "",
}: {
  items: LegendItem[];
  mark: "line" | "rect";
  className?: string;
}): ReactNode {
  return (
    <ul className={`flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground ${className}`}>
      {items.map((item) => (
        <li key={`${item.slot}-${item.name}`} className="flex min-w-0 items-center gap-1.5">
          <SeriesKey slot={item.slot} mark={mark} />
          <span className="truncate text-foreground">{item.name}</span>
          {item.extra !== undefined ? <span className="tabular-nums">{item.extra}</span> : null}
        </li>
      ))}
    </ul>
  );
}

export function SeriesKey({ slot, mark }: { slot: number; mark: "line" | "rect" }): ReactNode {
  return mark === "line" ? (
    <svg width="14" height="8" aria-hidden="true" className="shrink-0">
      <path d="M1 4h12" stroke={`var(--series-${slot})`} strokeWidth="2" strokeLinecap="round" />
    </svg>
  ) : (
    <svg width="10" height="10" aria-hidden="true" className="shrink-0">
      <rect width="10" height="10" rx="2" fill={`var(--series-${slot})`} />
    </svg>
  );
}
