import { describe, expect, test } from "bun:test";

import type { ConditionalRule } from "@/lib/api/types";
import { cellClass, matches, rowClass } from "./conditional";

const rule = (over: Partial<ConditionalRule>): ConditionalRule => ({
  column: "status",
  op: "eq",
  value: "disabled",
  style: "danger",
  target: "row",
  ...over,
});

describe("matches", () => {
  test("eq / ne", () => {
    expect(matches(rule({}), "disabled")).toBe(true);
    expect(matches(rule({}), "active")).toBe(false);
    expect(matches(rule({ op: "ne" }), "active")).toBe(true);
  });
  test("numeric comparisons", () => {
    expect(matches(rule({ op: "gt", value: "100" }), 150)).toBe(true);
    expect(matches(rule({ op: "gt", value: "100" }), 50)).toBe(false);
    expect(matches(rule({ op: "lte", value: "10" }), "10")).toBe(true);
  });
  test("contains, empty, not_empty", () => {
    expect(matches(rule({ op: "contains", value: "ERR" }), "an error")).toBe(true);
    expect(matches(rule({ op: "empty" }), "")).toBe(true);
    expect(matches(rule({ op: "empty" }), null)).toBe(true);
    expect(matches(rule({ op: "not_empty" }), "x")).toBe(true);
  });
});

describe("rowClass / cellClass", () => {
  const index = new Map([["status", 0], ["amount", 1]]);
  test("first matching row rule wins", () => {
    expect(rowClass(["disabled", 5], index, [rule({})])).toBe("cf-danger");
    expect(rowClass(["active", 5], index, [rule({})])).toBe("");
  });
  test("cell rule applies only to its column", () => {
    const r = rule({ target: "cell", column: "amount", op: "gt", value: "3", style: "warning" });
    expect(cellClass("amount", ["active", 5], 1, [r])).toBe("cf-warning");
    expect(cellClass("status", ["active", 5], 0, [r])).toBe("");
  });
});
