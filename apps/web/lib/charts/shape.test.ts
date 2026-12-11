import { describe, expect, test } from "bun:test";

import type { Cell, ResultColumn, Visualisation } from "@/lib/api/types";
import {
  MAX_SERIES,
  formatTicks,
  OTHER_SERIES,
  niceTicks,
  resolveAxes,
  toChartData,
  toStat,
  withUnit,
} from "./shape";

const vis = (over: Partial<Visualisation> = {}): Visualisation => ({
  type: "line",
  x: null,
  y: [],
  series: null,
  stacked: false,
  unit: null,
  decimals: null,
  stack_labels: true,
  ...over,
});
const col = (name: string, type: string): ResultColumn => ({ name, type });

describe("resolveAxes", () => {
  test("defaults to the time column as x and every number as y", () => {
    const columns = [col("orders", "int8"), col("day", "date"), col("revenue", "numeric")];
    expect(resolveAxes(columns, vis())).toEqual({ x: 1, y: [0, 2], series: -1 });
  });

  test("saved columns win over defaults", () => {
    const columns = [col("a", "text"), col("b", "int4"), col("c", "int4")];
    expect(resolveAxes(columns, vis({ x: "a", y: ["c"] }))).toEqual({ x: 0, y: [2], series: -1 });
  });
});

describe("toChartData", () => {
  test("time x values are sorted and parsed", () => {
    const rows: Cell[][] = [
      ["2026-01-02", 5],
      ["2026-01-01", 3],
    ];
    const data = toChartData([col("day", "date"), col("n", "int4")], rows, vis());
    expect(data?.xKind).toBe("time");
    expect(data?.series[0]?.points.map((p) => p.y)).toEqual([3, 5]);
    expect(data?.series[0]?.slot).toBe(1);
  });

  test("a series column pivots long rows into one series per value", () => {
    const rows: Cell[][] = [
      ["mon", "web", 1],
      ["mon", "app", 2],
      ["tue", "web", 3],
    ];
    const data = toChartData(
      [col("day", "text"), col("channel", "text"), col("n", "int4")],
      rows,
      vis({ x: "day", series: "channel", y: ["n"] }),
    );
    expect(data?.series.map((s) => s.name)).toEqual(["app", "web"]);
    expect(data?.series.map((s) => s.slot)).toEqual([1, 2]);
  });

  test("split series keep the same colour slot whatever order the rows arrive in", () => {
    const columns = [col("t", "text"), col("channel", "text"), col("n", "int4")];
    const settings = vis({ x: "t", series: "channel", y: ["n"] });
    const first = toChartData(columns, [["a", "web", 1], ["a", "app", 2], ["a", "partner", 3]], settings);
    const later = toChartData(columns, [["b", "partner", 1], ["b", "web", 2], ["b", "app", 3]], settings);
    const slots = (d: typeof first) => Object.fromEntries((d?.series ?? []).map((s) => [s.name, s.slot]));
    expect(slots(first)).toEqual(slots(later));
    expect(slots(first)).toEqual({ app: 1, partner: 2, web: 3 });
  });

  test("more than eight series fold into Other, keeping slots fixed", () => {
    const rows: Cell[][] = Array.from({ length: 12 }, (_, i) => ["x", `s${i}`, i]);
    const data = toChartData(
      [col("k", "text"), col("s", "text"), col("n", "int4")],
      rows,
      vis({ x: "k", series: "s", y: ["n"] }),
    );
    expect(data?.series).toHaveLength(MAX_SERIES);
    expect(data?.series.at(-1)?.name).toBe(OTHER_SERIES);
    expect(data?.series.at(-1)?.points[0]?.y).toBe(0 + 1 + 2 + 3 + 4);
  });

  test("no numeric column means nothing to chart", () => {
    expect(toChartData([col("a", "text"), col("b", "text")], [["x", "y"]], vis())).toBeNull();
  });

  test("null cells stay gaps rather than zeros", () => {
    const data = toChartData(
      [col("k", "text"), col("n", "int4")],
      [
        ["a", null],
        ["b", 2],
      ],
      vis(),
    );
    expect(data?.series[0]?.points.map((p) => p.y)).toEqual([null, 2]);
  });
});

describe("toStat", () => {
  test("uses the last row and keeps the previous one for the trend", () => {
    const stat = toStat(
      [col("day", "date"), col("n", "int4")],
      [
        ["2026-01-01", 4],
        ["2026-01-02", 6],
      ],
      vis({ type: "stat" }),
    );
    expect(stat).toEqual({ label: "n", value: 6, previous: 4 });
  });
});

describe("withUnit", () => {
  test("currency symbols go in front, other units after", () => {
    expect(withUnit("1.2K", "₹")).toBe("₹1.2K");
    expect(withUnit("-5", "$")).toBe("-$5");
    expect(withUnit("42", "%")).toBe("42%");
    expect(withUnit("120", "ms")).toBe("120 ms");
  });
});

describe("formatTicks", () => {
  test("uses only the decimals the step needs", () => {
    expect(formatTicks([0, 2.5, 5, 7.5, 10])).toEqual(["0.0", "2.5", "5.0", "7.5", "10.0"]);
    expect(formatTicks([0, 20, 40])).toEqual(["0", "20", "40"]);
    expect(formatTicks([0, 0.25, 0.5])).toEqual(["0.00", "0.25", "0.50"]);
    expect(formatTicks([0, 20000, 40000])).toEqual(["0", "20K", "40K"]);
  });
});

describe("niceTicks", () => {
  test("covers the range with round steps", () => {
    expect(niceTicks(0, 97)).toEqual([0, 20, 40, 60, 80, 100]);
  });

  test("a flat range still gets a usable axis", () => {
    expect(niceTicks(5, 5).length).toBeGreaterThan(1);
  });
});
