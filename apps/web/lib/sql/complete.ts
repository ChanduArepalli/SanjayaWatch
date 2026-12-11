/** Autocomplete for the SQL editor: suggests table names, column names and SQL keywords for the
 *  word under the caret. Pure and testable; the component handles the dropdown and the caret. */

import type { TableInfo } from "@/lib/api/types";

export type SuggestionKind = "table" | "column" | "keyword";
export type Suggestion = { label: string; insert: string; kind: SuggestionKind; detail?: string };

export const KEYWORDS = [
  "select", "from", "where", "group by", "order by", "having", "limit", "offset",
  "join", "left join", "right join", "inner join", "on", "as", "and", "or", "not",
  "is null", "is not null", "in", "like", "ilike", "between", "distinct", "union all",
  "asc", "desc", "case", "when", "then", "else", "end", "count(", "sum(", "avg(",
  "min(", "max(", "coalesce(", "date_trunc(", "generate_series(", "extract(", "now()",
  "current_date", "interval",
];

const WORD_CHAR = /[A-Za-z0-9_.]/;

export type Token = { text: string; from: number; to: number };

/** The identifier token the caret sits in (or just after). */
export function tokenAt(sql: string, caret: number): Token {
  let from = caret;
  while (from > 0 && WORD_CHAR.test(sql[from - 1] ?? "")) from -= 1;
  let to = caret;
  while (to < sql.length && WORD_CHAR.test(sql[to] ?? "")) to += 1;
  return { text: sql.slice(from, to), from, to };
}

/** The last keyword before `pos`, to bias suggestions (tables after FROM/JOIN, else columns). */
function priorKeyword(sql: string): "table" | "column" {
  const before = sql.toLowerCase();
  const from = before.lastIndexOf("from");
  const join = before.lastIndexOf("join");
  const where = Math.max(before.lastIndexOf("where"), before.lastIndexOf("select"), before.lastIndexOf("by"), before.lastIndexOf(","));
  return Math.max(from, join) > where ? "table" : "column";
}

function qualify(table: TableInfo): string {
  return table.schema_name === "public" ? table.name : `${table.schema_name}.${table.name}`;
}

const ALIAS_STOP = new Set([
  "on", "where", "group", "order", "having", "limit", "offset", "using", "left", "right",
  "inner", "outer", "full", "cross", "join", "union", "and", "or", "as", "select",
]);

/** Map every table alias and table name in the query to its TableInfo, so `alias.column` resolves.
 *  Approximate (not a parser): reads `from|join <table> [as] <alias>` after stripping literals. */
export function tableAliases(sql: string, tables: TableInfo[]): Map<string, TableInfo> {
  const byName = new Map<string, TableInfo>();
  for (const t of tables) {
    byName.set(t.name.toLowerCase(), t);
    byName.set(qualify(t).toLowerCase(), t);
  }
  const out = new Map<string, TableInfo>();
  const clause = /\b(?:from|join)\s+("?[A-Za-z_][\w$]*"?(?:\.[A-Za-z_][\w$]*)?)(?:\s+(?:as\s+)?("?[A-Za-z_][\w$]*"?))?/gi;
  for (const m of sql.matchAll(clause)) {
    const rawTable = (m[1] ?? "").replace(/"/g, "");
    const table = byName.get(rawTable.toLowerCase()) ?? byName.get(rawTable.split(".").pop()?.toLowerCase() ?? "");
    if (table === undefined) continue;
    out.set(rawTable.toLowerCase(), table); // the table name itself can qualify columns
    out.set(table.name.toLowerCase(), table);
    const alias = (m[2] ?? "").replace(/"/g, "");
    if (alias !== "" && !ALIAS_STOP.has(alias.toLowerCase())) out.set(alias.toLowerCase(), table);
  }
  return out;
}

export function suggestions(sql: string, caret: number, tables: TableInfo[]): {
  token: Token;
  items: Suggestion[];
} {
  const token = tokenAt(sql, caret);
  const query = token.text.toLowerCase();

  // `alias.column` / `table.column`: suggest that table's columns, keeping the qualifier.
  const dot = token.text.lastIndexOf(".");
  if (dot >= 0) {
    const qualifier = token.text.slice(0, dot);
    const partial = token.text.slice(dot + 1).toLowerCase();
    const table = tableAliases(sql, tables).get(qualifier.toLowerCase());
    if (table !== undefined) {
      const starts: Suggestion[] = [];
      const contains: Suggestion[] = [];
      for (const column of table.columns) {
        const low = column.name.toLowerCase();
        if (low === partial) continue;
        const item: Suggestion = {
          label: `${qualifier}.${column.name}`,
          insert: `${qualifier}.${column.name}`,
          kind: "column",
          detail: column.type,
        };
        if (partial === "" || low.startsWith(partial)) starts.push(item);
        else if (low.includes(partial)) contains.push(item);
      }
      return { token, items: [...starts, ...contains].slice(0, 8) };
    }
    // qualifier didn't resolve — fall through to the generic matcher below
  }

  if (query.length === 0) return { token, items: [] };

  const prefersTables = priorKeyword(sql.slice(0, token.from)) === "table";
  const tableItems: Suggestion[] = tables.map((t) => ({
    label: qualify(t),
    insert: qualify(t),
    kind: "table",
    detail: `${t.columns.length} cols`,
  }));
  const columnItems: Suggestion[] = [];
  const seenColumn = new Set<string>();
  for (const table of tables) {
    for (const column of table.columns) {
      if (!seenColumn.has(column.name)) {
        seenColumn.add(column.name);
        columnItems.push({
          label: column.name,
          insert: column.name,
          kind: "column",
          detail: column.type,
        });
      }
    }
  }
  const keywordItems: Suggestion[] = KEYWORDS.map((k) => ({ label: k, insert: k, kind: "keyword" }));

  const pool = prefersTables
    ? [...tableItems, ...columnItems, ...keywordItems]
    : [...columnItems, ...tableItems, ...keywordItems];

  const starts: Suggestion[] = [];
  const contains: Suggestion[] = [];
  const seen = new Set<string>();
  for (const item of pool) {
    const key = `${item.kind}:${item.label}`;
    if (seen.has(key)) continue;
    const low = item.label.toLowerCase();
    if (low === query) continue;
    if (low.startsWith(query)) {
      starts.push(item);
      seen.add(key);
    } else if (low.includes(query)) {
      contains.push(item);
      seen.add(key);
    }
  }
  return { token, items: [...starts, ...contains].slice(0, 8) };
}

/** Apply a suggestion: returns the new SQL and where the caret should land. */
export function applySuggestion(sql: string, token: Token, item: Suggestion): {
  sql: string;
  caret: number;
} {
  const next = `${sql.slice(0, token.from)}${item.insert}${sql.slice(token.to)}`;
  return { sql: next, caret: token.from + item.insert.length };
}
