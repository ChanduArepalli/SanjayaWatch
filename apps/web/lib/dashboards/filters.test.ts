import { describe, expect, test } from "bun:test";

import type { DashboardFilter } from "@/lib/api/types";
import { filterValues, mapForCard, resolveTimeRange } from "./filters";

const now = Date.parse("2026-12-11T12:00:00Z");

describe("resolveTimeRange", () => {
  test("relative preset subtracts from now", () => {
    const { since, until } = resolveTimeRange({ preset: "1h" }, now);
    expect(until).toBe("2026-12-11T12:00:00.000Z");
    expect(since).toBe("2026-12-11T11:00:00.000Z");
  });
  test("this month starts at the 1st", () => {
    const { since } = resolveTimeRange({ preset: "month" }, now);
    expect(new Date(since).getDate()).toBe(1);
  });
});

describe("filterValues", () => {
  const timeFilter: DashboardFilter = {
    id: "range", label: "Range", type: "time_range", default: null, options: [],
    since_var: "since", until_var: "until",
  };
  const selectFilter: DashboardFilter = {
    id: "status", label: "Status", type: "select", default: null, options: ["active", "disabled"],
    since_var: "since", until_var: "until",
  };
  test("time_range fills since/until once a preset is chosen", () => {
    const v = filterValues([timeFilter], { range: { preset: "1h" } });
    expect(typeof v.since).toBe("string");
    expect(typeof v.until).toBe("string");
  });
  test("unset time_range applies its default window", () => {
    const v = filterValues([timeFilter], {});
    expect(typeof v.since).toBe("string");
    expect(typeof v.until).toBe("string");
  });
  test("select fills its own variable", () => {
    expect(filterValues([selectFilter], { status: { value: "active" } })).toEqual({ status: "active" });
  });
});

describe("mapForCard", () => {
  test("renames filter variables to question variables", () => {
    expect(mapForCard({ since: "x" }, { since: "from_ts" })).toEqual({ since: "x", from_ts: "x" });
  });
});
