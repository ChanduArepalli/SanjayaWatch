import { format } from "sql-formatter";

/**
 * Pretty-print (auto-align / indent) a SQL query with the PostgreSQL dialect.
 *
 * SanjayaWatch template constructs are preserved verbatim: `{{variable}}` and `{{snippet: name}}`
 * are declared as custom parameters so the formatter leaves them intact, and `[[ optional ]]`
 * clauses are swapped for safe placeholders around formatting and restored afterwards. Anything
 * the formatter can't parse falls back to the original text unchanged.
 */
export function formatSql(sql: string): string {
  const blocks: string[] = [];
  // Protect [[ optional ]] clauses — replace with an identifier-like placeholder the formatter
  // won't touch, then restore. (Formatted on its own so inner SQL still gets indented reasonably.)
  const guarded = sql.replace(/\[\[([\s\S]*?)\]\]/g, (match) => {
    blocks.push(match);
    return `sw_opt_${blocks.length - 1}`;
  });

  try {
    let out = format(guarded, {
      language: "postgresql",
      keywordCase: "lower", // match the project's lowercase house style
      paramTypes: { custom: [{ regex: "\\{\\{[^}]*\\}\\}" }] },
    });
    out = out.replace(/sw_opt_(\d+)/g, (_m, i: string) => blocks[Number(i)] ?? "");
    return out;
  } catch {
    return sql; // unparseable (mid-edit, exotic syntax) — leave it as the user typed it
  }
}
