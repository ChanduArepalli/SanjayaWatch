"use client";

import { useMemo, useState } from "react";

import { useDisplay } from "@/lib/display/context";
import type { Formatters } from "@/lib/display/format";
import type { KeyboardEvent, PointerEvent, ReactNode } from "react";

import { niceTicks, withUnit } from "@/lib/charts/shape";
import type { ChartData } from "@/lib/charts/shape";

import { Legend } from "./legend";
import { ChartTooltip } from "./tooltip";
import type { TooltipRow } from "./tooltip";
import { useSize } from "./use-size";

type Kind = "line" | "area" | "bar";

const CHAR = 6.6; // approximate width of one 11px axis character
const BAR_MAX = 24;
const GAP = 2;
const RADIUS = 4;
const LABEL_MIN_SEPARATION = 16;

type Layout = {
  xs: (number | string)[];
  labels: string[];
  values: (number | null)[][];
  stacks: { lower: number; upper: number }[][] | null;
  yTicks: number[];
  yMin: number;
  yMax: number;
  continuous: boolean;
  xMin: number;
  xMax: number;
};

function layoutOf(data: ChartData, kind: Kind, stacked: boolean, d: Formatters): Layout {
  const seen = new Map<string, number | string>();
  for (const series of data.series) {
    for (const point of series.points) {
      seen.set(String(point.x), point.x);
    }
  }
  let xs = [...seen.values()];
  const numericX = data.xKind !== "category";
  if (numericX) {
    xs = xs.sort((a, b) => Number(a) - Number(b));
  }
  const continuous = numericX && kind !== "bar";
  const xNumbers = xs.map(Number);
  const xMin = Math.min(...xNumbers);
  const xMax = Math.max(...xNumbers);
  const span = xMax - xMin;
  const labels = xs.map((x) =>
    data.xKind === "time" && typeof x === "number"
      ? kind === "bar"
        ? d.timeTick(x, span)
        : d.timestamp(x)
      : typeof x === "number"
        ? d.number(x)
        : x,
  );
  const values = data.series.map((series) => {
    const byX = new Map(series.points.map((p) => [String(p.x), p.y]));
    return xs.map((x) => byX.get(String(x)) ?? null);
  });
  let stacks: Layout["stacks"] = null;
  let low = 0;
  let high = 0;
  if (stacked && kind !== "line") {
    stacks = values.map(() => []);
    xs.forEach((_, i) => {
      let running = 0;
      values.forEach((row, s) => {
        const value = Math.max(0, row[i] ?? 0);
        stacks?.[s]?.push({ lower: running, upper: running + value });
        running += value;
      });
      high = Math.max(high, running);
    });
  } else {
    const all = values.flat().filter((v): v is number => v !== null);
    low = all.length > 0 ? Math.min(...all) : 0;
    high = all.length > 0 ? Math.max(...all) : 1;
    const includeZero = kind !== "line" || low <= 0 || (high - low) / Math.abs(high) > 0.35;
    if (includeZero) {
      low = Math.min(0, low);
      high = Math.max(0, high);
    }
  }
  const yTicks = niceTicks(low, high);
  return {
    xs,
    labels,
    values,
    stacks,
    yTicks,
    yMin: yTicks[0] ?? 0,
    yMax: yTicks[yTicks.length - 1] ?? 1,
    continuous,
    xMin,
    xMax,
  };
}

/** A bar with a 4px rounded data end and a square end on the baseline. */
function barPath(x: number, y0: number, y1: number, width: number, roundTop: boolean): string {
  const top = Math.min(y0, y1);
  const bottom = Math.max(y0, y1);
  const r = Math.min(RADIUS, width / 2, bottom - top);
  if (r <= 0) {
    return `M${x},${top}h${width}v${bottom - top}h${-width}z`;
  }
  return roundTop
    ? `M${x},${bottom}V${top + r}Q${x},${top} ${x + r},${top}H${x + width - r}Q${x + width},${top} ${x + width},${top + r}V${bottom}z`
    : `M${x},${top}H${x + width}V${bottom - r}Q${x + width},${bottom} ${x + width - r},${bottom}H${x + r}Q${x},${bottom} ${x},${bottom - r}z`;
}

export function CartesianChart({
  data,
  kind,
  stacked,
  unit,
  decimals,
  label,
}: {
  data: ChartData;
  kind: Kind;
  stacked: boolean;
  unit: string | null | undefined;
  decimals: number | null | undefined;
  label: string;
}): ReactNode {
  const [ref, size] = useSize<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const d = useDisplay();
  const layout = useMemo(() => layoutOf(data, kind, stacked, d), [data, kind, stacked, d]);
  const many = data.series.length > 1;
  const legendMark = kind === "line" ? "line" : "rect";

  const fmt = (value: number): string => withUnit(d.number(value, decimals), unit);
  const tickText = d.ticks(layout.yTicks);
  const left = Math.max(28, Math.max(...tickText.map((t) => t.length)) * CHAR + 10);

  // End labels name each line where it finishes — only for 2–4 series whose ends sit apart.
  const endLabels = useMemo(() => {
    if (kind === "bar" || stacked || data.series.length < 2 || data.series.length > 4) {
      return null;
    }
    const ends = layout.values.map((row) => {
      for (let i = row.length - 1; i >= 0; i -= 1) {
        const v = row[i];
        if (v !== null && v !== undefined) {
          return { index: i, value: v };
        }
      }
      return null;
    });
    if (ends.some((end) => end === null || end.index !== layout.xs.length - 1)) {
      return null;
    }
    return ends as { index: number; value: number }[];
  }, [kind, stacked, data.series.length, layout]);

  const labelRoom =
    endLabels === null
      ? 0
      : Math.min(110, Math.max(...data.series.map((s) => s.name.length)) * CHAR + 14);
  const margin = { top: 10, right: 12 + labelRoom, bottom: 24, left };
  const width = size.width;
  const height = size.height;
  const plotW = Math.max(0, width - margin.left - margin.right);
  const plotH = Math.max(0, height - margin.top - margin.bottom);
  const n = layout.xs.length;

  const y = (value: number): number =>
    margin.top + plotH - ((value - layout.yMin) / (layout.yMax - layout.yMin || 1)) * plotH;
  const step = n > 0 ? plotW / n : plotW;
  const xAt = (i: number): number => {
    if (layout.continuous) {
      const span = layout.xMax - layout.xMin;
      const value = Number(layout.xs[i]);
      return margin.left + (span === 0 ? plotW / 2 : ((value - layout.xMin) / span) * plotW);
    }
    return margin.left + step * (i + 0.5);
  };

  const endLabelsFit =
    endLabels !== null &&
    endLabels
      .map((end) => y(end.value))
      .sort((a, b) => a - b)
      .every((value, i, sorted) => i === 0 || value - (sorted[i - 1] ?? 0) >= LABEL_MIN_SEPARATION);

  // X-axis ticks: evenly spread, never overlapping.
  const xTicks: { x: number; text: string }[] = [];
  if (plotW > 0 && n > 0) {
    if (layout.continuous && data.xKind === "time") {
      const count = Math.max(2, Math.floor(plotW / 90));
      const span = layout.xMax - layout.xMin;
      for (let k = 0; k < count; k += 1) {
        const value = layout.xMin + (span * k) / Math.max(1, count - 1);
        const x = margin.left + (span === 0 ? plotW / 2 : (k / Math.max(1, count - 1)) * plotW);
        xTicks.push({ x, text: d.timeTick(value, span) });
        if (span === 0) break;
      }
    } else if (layout.continuous) {
      for (const value of niceTicks(layout.xMin, layout.xMax, Math.max(2, Math.floor(plotW / 80)))) {
        if (value >= layout.xMin && value <= layout.xMax) {
          const span = layout.xMax - layout.xMin || 1;
          xTicks.push({
            x: margin.left + ((value - layout.xMin) / span) * plotW,
            text: d.number(value),
          });
        }
      }
    } else {
      const longest = Math.max(...layout.labels.map((l) => Math.min(l.length, 14)));
      const every = Math.max(1, Math.ceil(((longest * CHAR + 12) * n) / plotW));
      layout.labels.forEach((text, i) => {
        if (i % every === 0) {
          const room = Math.floor((step * every - 8) / CHAR);
          xTicks.push({ x: xAt(i), text: text.length > room ? `${text.slice(0, Math.max(1, room - 1))}…` : text });
        }
      });
    }
  }

  const pick = (clientX: number, rect: DOMRect): void => {
    const px = clientX - rect.left;
    let best = 0;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let i = 0; i < n; i += 1) {
      const distance = Math.abs(xAt(i) - px);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = i;
      }
    }
    setHover(best);
  };

  const onPointerMove = (event: PointerEvent<SVGRectElement>): void => {
    const svg = event.currentTarget.ownerSVGElement;
    if (svg !== null) {
      pick(event.clientX, svg.getBoundingClientRect());
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      const delta = event.key === "ArrowRight" ? 1 : -1;
      setHover((current) => Math.min(n - 1, Math.max(0, (current ?? (delta > 0 ? -1 : n)) + delta)));
    } else if (event.key === "Escape") {
      setHover(null);
    }
  };

  const tooltipRows: TooltipRow[] =
    hover === null
      ? []
      : data.series.flatMap((series, s) => {
          const value = layout.values[s]?.[hover];
          return value === null || value === undefined
            ? []
            : [{ name: series.name, slot: series.slot, value: fmt(value) }];
        });

  const baseline = y(Math.max(layout.yMin, Math.min(0, layout.yMax)));

  const lines = data.series.map((series, s) => {
    const row = layout.values[s] ?? [];
    const stack = layout.stacks?.[s];
    const segments: string[] = [];
    const areas: string[] = [];
    let current: { x: number; y: number; lower: number }[] = [];
    const flush = (): void => {
      if (current.length > 0) {
        segments.push(current.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(""));
        const top = current.map((p) => `${p.x},${p.y}`).join("L");
        const bottom = [...current].reverse().map((p) => `${p.x},${p.lower}`).join("L");
        areas.push(`M${top}L${bottom}Z`);
      }
      current = [];
    };
    row.forEach((value, i) => {
      if (value === null) {
        flush();
        return;
      }
      const upper = stack?.[i]?.upper ?? value;
      const lower = stack?.[i]?.lower ?? Math.max(layout.yMin, Math.min(0, layout.yMax));
      current.push({ x: xAt(i), y: y(upper), lower: y(lower) });
    });
    flush();
    const lonely = row.flatMap((value, i) =>
      value !== null && (row[i - 1] ?? null) === null && (row[i + 1] ?? null) === null
        ? [{ x: xAt(i), y: y(stack?.[i]?.upper ?? value) }]
        : [],
    );
    return { series, segments, areas, lonely };
  });

  const bars: { key: string; d: string; slot: number }[] = [];
  if (kind === "bar") {
    const count = data.series.length;
    const groupWidth = Math.min(step * 0.8, layout.stacks !== null ? BAR_MAX : count * BAR_MAX + (count - 1) * GAP);
    const barWidth = layout.stacks !== null ? groupWidth : Math.max(1, (groupWidth - (count - 1) * GAP) / count);
    layout.xs.forEach((_, i) => {
      const center = xAt(i);
      if (layout.stacks !== null) {
        const topIndex = layout.stacks.reduce(
          (top, stack, s) => ((stack[i]?.upper ?? 0) > (stack[i]?.lower ?? 0) ? s : top),
          -1,
        );
        layout.stacks.forEach((stack, s) => {
          const seg = stack[i];
          if (seg === undefined || seg.upper <= seg.lower) return;
          const y0 = y(seg.lower) - (seg.lower > 0 ? GAP / 2 : 0);
          const y1 = y(seg.upper) + (s !== topIndex ? GAP / 2 : 0);
          if (y0 - y1 <= 0) return;
          bars.push({
            key: `${s}-${i}`,
            d: barPath(center - barWidth / 2, y0, y1, barWidth, s === topIndex),
            slot: data.series[s]?.slot ?? 1,
          });
        });
      } else {
        layout.values.forEach((row, s) => {
          const value = row[i];
          if (value === null || value === undefined || value === 0) return;
          const x = center - groupWidth / 2 + s * (barWidth + GAP);
          bars.push({
            key: `${s}-${i}`,
            d: barPath(x, baseline, y(value), barWidth, value > 0),
            slot: data.series[s]?.slot ?? 1,
          });
        });
      }
    });
  }

  const ready = width > 0 && height > 0 && n > 0;
  const hoverX = hover === null ? 0 : xAt(hover);

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      {many ? <Legend items={data.series} mark={legendMark} /> : null}
      <div
        ref={ref}
        className="relative min-h-0 flex-1 outline-none"
        tabIndex={0}
        role="img"
        aria-label={label}
        onKeyDown={onKeyDown}
        onBlur={() => setHover(null)}
      >
        {ready ? (
          <svg width={width} height={height} className="absolute inset-0 overflow-visible">
            {layout.yTicks.map((tick, i) => (
              <g key={tick}>
                <line
                  x1={margin.left}
                  x2={margin.left + plotW}
                  y1={y(tick)}
                  y2={y(tick)}
                  stroke="var(--border)"
                  strokeWidth={1}
                  shapeRendering="crispEdges"
                />
                <text
                  x={margin.left - 8}
                  y={y(tick)}
                  dy="0.32em"
                  textAnchor="end"
                  className="fill-muted-foreground text-[11px] tabular-nums"
                >
                  {tickText[i]}
                </text>
              </g>
            ))}
            {xTicks.map((tick) => (
              <text
                key={`${tick.x}-${tick.text}`}
                x={tick.x}
                y={margin.top + plotH + 16}
                textAnchor="middle"
                className="fill-muted-foreground text-[11px] tabular-nums"
              >
                {tick.text}
              </text>
            ))}
            {kind === "bar" && hover !== null ? (
              <rect
                x={hoverX - step / 2}
                y={margin.top}
                width={step}
                height={plotH}
                fill="var(--muted)"
                opacity={0.7}
              />
            ) : null}
            {kind === "bar"
              ? bars.map((bar) => (
                  <path key={bar.key} d={bar.d} fill={`var(--series-${bar.slot})`} />
                ))
              : lines.map(({ series, segments, areas, lonely }) => (
                  <g key={`${series.slot}-${series.name}`}>
                    {kind === "area"
                      ? areas.map((d) => (
                          <path
                            key={d}
                            d={d}
                            fill={`var(--series-${series.slot})`}
                            opacity={layout.stacks !== null ? 0.22 : 0.1}
                          />
                        ))
                      : null}
                    {segments.map((d) => (
                      <path
                        key={d}
                        d={d}
                        fill="none"
                        stroke={`var(--series-${series.slot})`}
                        strokeWidth={2}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                    ))}
                    {lonely.map((p) => (
                      <circle
                        key={`${p.x}`}
                        cx={p.x}
                        cy={p.y}
                        r={4}
                        fill={`var(--series-${series.slot})`}
                        stroke="var(--chart-surface)"
                        strokeWidth={2}
                      />
                    ))}
                  </g>
                ))}
            {endLabels !== null && endLabelsFit
              ? endLabels.map((end, s) => (
                  <text
                    key={data.series[s]?.name}
                    x={xAt(end.index) + 8}
                    y={y(end.value)}
                    dy="0.32em"
                    className="fill-foreground text-[11px]"
                  >
                    {data.series[s]?.name}
                  </text>
                ))
              : null}
            {kind !== "bar" && hover !== null ? (
              <g pointerEvents="none">
                <line
                  x1={hoverX}
                  x2={hoverX}
                  y1={margin.top}
                  y2={margin.top + plotH}
                  stroke="var(--muted-foreground)"
                  strokeWidth={1}
                  shapeRendering="crispEdges"
                />
                {data.series.map((series, s) => {
                  const value = layout.values[s]?.[hover];
                  if (value === null || value === undefined) return null;
                  const top = layout.stacks?.[s]?.[hover]?.upper ?? value;
                  return (
                    <circle
                      key={`${series.slot}-${series.name}`}
                      cx={hoverX}
                      cy={y(top)}
                      r={4}
                      fill={`var(--series-${series.slot})`}
                      stroke="var(--chart-surface)"
                      strokeWidth={2}
                    />
                  );
                })}
              </g>
            ) : null}
            <rect
              x={margin.left - 6}
              y={0}
              width={plotW + 12}
              height={margin.top + plotH}
              fill="transparent"
              onPointerMove={onPointerMove}
              onPointerLeave={() => setHover(null)}
            />
          </svg>
        ) : null}
        {ready && hover !== null && tooltipRows.length > 0 ? (
          <ChartTooltip
            title={layout.labels[hover] ?? ""}
            rows={tooltipRows}
            left={hoverX}
            top={margin.top}
            alignRight={hoverX > width * 0.6}
            mark={legendMark}
          />
        ) : null}
      </div>
    </div>
  );
}
