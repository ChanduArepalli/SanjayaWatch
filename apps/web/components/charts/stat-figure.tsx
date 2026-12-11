"use client";

import type { ReactNode } from "react";

import { ArrowDownIcon, ArrowUpIcon } from "@/components/ui/icons";
import { withUnit } from "@/lib/charts/shape";
import { useDisplay } from "@/lib/display/context";

/** A single headline number with its change from the previous row. Direction is shown with an
 *  arrow and words; it is not coloured, because whether "up" is good depends on the metric. */
export function StatFigure({
  label,
  value,
  previous,
  unit,
  decimals,
}: {
  label: string;
  value: number | null;
  previous: number | null;
  unit: string | null | undefined;
  decimals: number | null | undefined;
}): ReactNode {
  const d = useDisplay();
  const change =
    value !== null && previous !== null && previous !== 0
      ? ((value - previous) / Math.abs(previous)) * 100
      : null;
  return (
    <div className="flex h-full flex-col justify-center gap-1">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="text-4xl font-semibold tracking-tight @lg:text-5xl">
        {value === null ? "—" : withUnit(d.number(value, decimals), unit)}
      </p>
      {change !== null ? (
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          {change >= 0 ? <ArrowUpIcon size={12} /> : <ArrowDownIcon size={12} />}
          <span className="tabular-nums">{Math.abs(change).toFixed(1)}%</span>
          <span>vs previous row</span>
        </p>
      ) : null}
    </div>
  );
}
