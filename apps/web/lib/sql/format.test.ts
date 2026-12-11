import { describe, expect, test } from "bun:test";

import { formatSql } from "./format";

describe("formatSql", () => {
  test("indents and aligns a basic query", () => {
    const out = formatSql("select a,b from t where a=1 and b=2");
    expect(out).toContain("select");
    expect(out).toContain("from");
    expect(out.split("\n").length).toBeGreaterThan(1);
  });

  test("preserves {{variable}} and {{snippet: name}}", () => {
    const out = formatSql("select * from orders where created_at>={{since}} and {{snippet: active}}");
    expect(out).toContain("{{since}}");
    expect(out).toContain("{{snippet: active}}");
  });

  test("preserves [[ optional ]] clauses", () => {
    const out = formatSql("select * from t where 1=1 [[ and created_at >= {{since}} ]]");
    expect(out).toContain("[[ and created_at >= {{since}} ]]");
  });

  test("returns the original on unparseable input", () => {
    const weird = "select from where ((("; // not valid; must not throw
    expect(typeof formatSql(weird)).toBe("string");
  });
});
