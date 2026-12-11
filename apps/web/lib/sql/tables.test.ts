import { describe, expect, test } from "bun:test";

import { tablesInSql } from "./tables";

describe("tablesInSql", () => {
  test("picks table names after from and join", () => {
    expect(
      tablesInSql("select * from orders o join customers c on c.id = o.customer_id"),
    ).toEqual(["orders", "customers"]);
  });

  test("handles schema-qualified names and dedupes", () => {
    expect(tablesInSql("select * from sales.orders, sales.orders x")).toEqual(["sales.orders"]);
  });

  test("skips subqueries and comments and strings", () => {
    expect(tablesInSql("select * from (select 1) t -- from fake\nwhere a = 'from x'")).toEqual([]);
  });
});
