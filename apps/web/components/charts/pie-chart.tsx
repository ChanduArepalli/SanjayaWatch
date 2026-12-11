"use client";

import { useState } from "react";

import { useDisplay } from "@/lib/display/context";
import type { ReactNode } from "react";

import { MAX_SERIES, OTHER_SERIES, withUnit } from "@/lib/charts/shape";
import type { ChartData } from "@/lib/charts/shape";

import { Legend } from "./legend";
import { ChartTooltip } from "./tooltip";
import { useSize } from "./use-size";

type Slice = { name: string; value: number; slot: number };

const byName = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

function slicesOf(data: ChartData, timestamp: (ms: number) => string): Slice[] {
  const first = data.series[0];
  if (first === undefined) return [];
  const raw = first.points
    .filter((p): p is { x: number | string; y: number } => p.y !== null && p.y > 0)
    .map((p) => ({
      name: data.xKind === "time" && typeof p.x === "number" ? timestamp(p.x) : String(p.x),
      value: p.y,
    }));
  // Keep the biggest slices, but give colours by name so a slice keeps its colour when the
  // ranking changes between refreshes.
  const biggest = [...raw].sort((a, b) => b.value - a.value);
  const keep = biggest.slice(0, raw.length <= MAX_SERIES ? MAX_SERIES : MAX_SERIES - 1);
  const slots = new Map(
    [...keep].sort((a, b) => byName.compare(a.name, b.name)).map((s, i) => [s.name, i + 1]),
  );
  const kept = keep.map((s) => ({ ...s, slot: slots.get(s.name) ?? 1 }));
  if (raw.length <= MAX_SERIES) {
    return kept;
  }
  const rest = biggest.slice(MAX_SERIES - 1).reduce((sum, s) => sum + s.value, 0);
  return [...kept, { name: OTHER_SERIES, value: rest, slot: MAX_SERIES }];
}

function arc(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number): string {
  const large = a1 - a0 > Math.PI ? 1 : 0;
  const p = (r: number, a: number): string => `${cx + r * Math.sin(a)},${cy - r * Math.cos(a)}`;
  if (a1 - a0 >= Math.PI * 2 - 1e-6) {
    const mid = a0 + Math.PI;
    return `M${p(r1, a0)}A${r1},${r1} 0 1 1 ${p(r1, mid)}A${r1},${r1} 0 1 1 ${p(r1, a0)}M${p(r0, a0)}A${r0},${r0} 0 1 0 ${p(r0, mid)}A${r0},${r0} 0 1 0 ${p(r0, a0)}Z`;
  }
  return `M${p(r1, a0)}A${r1},${r1} 0 ${large} 1 ${p(r1, a1)}L${p(r0, a1)}A${r0},${r0} 0 ${large} 0 ${p(r0, a0)}Z`;
}

/** Donut: share of a whole, up to eight parts (the rest fold into "Other"). */
export function PieChart({
  data,
  unit,
  decimals,
  label,
}: {
  data: ChartData;
  unit: string | null | undefined;
  decimals: number | null | undefined;
  label: string;
}): ReactNode {
  const [ref, size] = useSize<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const d = useDisplay();
  const slices = slicesOf(data, d.timestamp);
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const share = (value: number): string => `${((value / (total || 1)) * 100).toFixed(1)}%`;
  const r1 = Math.max(0, Math.min(size.width, size.height) / 2 - 4);
  const r0 = r1 * 0.62;
  const cx = size.width / 2;
  const cy = size.height / 2;
  const ends = slices.reduce<number[]>(
    (acc, slice) => [...acc, (acc.at(-1) ?? 0) + (slice.value / (total || 1)) * Math.PI * 2],
    [],
  );
  const paths = slices.map((slice, i) => {
    const start = i === 0 ? 0 : (ends[i - 1] ?? 0);
    const end = ends[i] ?? start;
    return { slice, d: arc(cx, cy, r0, r1, start, end), mid: (start + end) / 2 };
  });
  const hovered = hover === null ? undefined : paths[hover];

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 @md:flex-row @md:items-center">
      <div ref={ref} className="relative min-h-0 flex-1 @md:self-stretch" role="img" aria-label={label}>
        {r1 > 0 ? (
          <svg width={size.width} height={size.height} className="absolute inset-0">
            {paths.map(({ slice, d: pathD }, i) => (
              <path
                key={`${slice.slot}-${slice.name}`}
                d={pathD}
                fill={`var(--series-${slice.slot})`}
                stroke="var(--chart-surface)"
                strokeWidth={2}
                opacity={hover === null || hover === i ? 1 : 0.55}
                tabIndex={0}
                aria-label={`${slice.name}: ${withUnit(d.number(slice.value, decimals), unit)}, ${share(slice.value)}`}
                onPointerEnter={() => setHover(i)}
                onPointerLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                className="outline-none"
              />
            ))}
            <text x={cx} y={cy - 6} textAnchor="middle" className="fill-muted-foreground text-[11px]">
              Total
            </text>
            <text x={cx} y={cy + 12} textAnchor="middle" className="fill-foreground text-sm font-semibold">
              {withUnit(d.number(total, decimals), unit)}
            </text>
          </svg>
        ) : null}
        {hovered !== undefined ? (
          <ChartTooltip
            title={hovered.slice.name}
            rows={[
              {
                name: share(hovered.slice.value),
                slot: hovered.slice.slot,
                value: withUnit(d.number(hovered.slice.value, decimals), unit),
              },
            ]}
            left={cx + Math.sin(hovered.mid) * r1 * 0.8}
            top={cy - Math.cos(hovered.mid) * r1 * 0.8}
            alignRight={Math.sin(hovered.mid) > 0.3}
            mark="rect"
          />
        ) : null}
      </div>
      <Legend
        items={slices.map((s) => ({ name: s.name, slot: s.slot, extra: share(s.value) }))}
        mark="rect"
        className="@md:max-w-[45%] @md:flex-col"
      />
    </div>
  );
}
