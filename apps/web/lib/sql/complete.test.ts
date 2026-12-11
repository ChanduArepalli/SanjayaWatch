import { describe, expect, test } from "bun:test";

import type { TableInfo } from "@/lib/api/types";
import { applySuggestion, suggestions, tokenAt } from "./complete";

const tables: TableInfo[] = [
  {
    schema_name: "public",
    name: "orders",
    kind: "table",
    columns: [
      { name: "id", type: "bigint", is_nullable: false },
      { name: "channel", type: "text", is_nullable: false },
      { name: "created_at", type: "timestamp with time zone", is_nullable: false },
    ],
  },
  {
    schema_name: "public",
    name: "customers",
    kind: "table",
    columns: [{ name: "id", type: "bigint", is_nullable: false }],
  },
];

describe("tokenAt", () => {
  test("finds the word under the caret", () => {
    expect(tokenAt("select cha", 10)).toEqual({ text: "cha", from: 7, to: 10 });
  });
});

describe("suggestions", () => {
  test("after FROM, tables rank first", () => {
    const { items } = suggestions("select * from ord", 17, tables);
    expect(items[0]?.label).toBe("orders");
    expect(items[0]?.kind).toBe("table");
  });

  test("in the select list, columns rank first", () => {
    const { items } = suggestions("select chan from orders", 11, tables);
    expect(items[0]?.label).toBe("channel");
    expect(items[0]?.kind).toBe("column");
  });

  test("matches keywords too", () => {
    const { items } = suggestions("select * from orders grou", 25, tables);
    expect(items.some((i) => i.label === "group by")).toBe(true);
  });

  test("no suggestions for an empty token", () => {
    expect(suggestions("select ", 7, tables).items).toEqual([]);
  });
});

describe("applySuggestion", () => {
  test("replaces the token and moves the caret", () => {
    const token = tokenAt("select cha", 10);
    const result = applySuggestion("select cha", token, {
      label: "channel",
      insert: "channel",
      kind: "column",
    });
    expect(result.sql).toBe("select channel");
    expect(result.caret).toBe(14);
  });
});

describe("alias-qualified column suggestions", () => {
  const schema = [
    { name: "accounts_user", schema_name: "public", kind: "table",
      columns: [
        { name: "id", type: "int8", is_nullable: false },
        { name: "organisation_id", type: "int8", is_nullable: true },
      ] },
    { name: "accounts_organisation", schema_name: "public", kind: "table",
      columns: [
        { name: "id", type: "int8", is_nullable: false },
        { name: "name", type: "text", is_nullable: true },
        { name: "organisation_type", type: "text", is_nullable: true },
      ] },
  ] as unknown as import("@/lib/api/types").TableInfo[];

  const sql =
    "select organisation_id, org. from accounts_user left join accounts_organisation org on org.id = organisation_id";

  test("suggests the aliased table's columns after `org.`", () => {
    const caret = sql.indexOf("org.") + 4; // right after the dot in the select list
    const { items } = suggestions(sql, caret, schema);
    const labels = items.map((i) => i.label);
    expect(labels).toContain("org.name");
    expect(labels).toContain("org.organisation_type");
    expect(labels).toContain("org.id");
  });

  test("filters the aliased columns by the partial after the dot", () => {
    const q = "select org.nam from accounts_organisation org";
    const caret = q.indexOf("org.nam") + "org.nam".length;
    const { items } = suggestions(q, caret, schema);
    expect(items.map((i) => i.label)).toEqual(["org.name"]);
  });

  test("resolves the bare table name as a qualifier too", () => {
    const q = "select accounts_user.organ from accounts_user";
    const caret = q.indexOf(".organ") + ".organ".length;
    const { items } = suggestions(q, caret, schema);
    expect(items.map((i) => i.label)).toContain("accounts_user.organisation_id");
  });
});
