/** Best-effort list of table names a query reads, for badges in the saved-queries list.

Approximate on purpose: it strips comments and quoted text, then takes the identifier after each
FROM or JOIN (skipping subqueries). Good enough to label a query; not a parser. */

const _WORD = /[A-Za-z_][A-Za-z0-9_$.]*/;

function stripLiterals(sql: string): string {
  return sql
    .replace(/--[^\n]*/g, " ")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/'(?:[^']|'')*'/g, " ")
    .replace(/\$(\w*)\$[\s\S]*?\$\1\$/g, " ")
    .replace(/"(?:[^"]|"")*"/g, (m) => m); // keep quoted identifiers as-is
}

export function tablesInSql(sql: string, max = 6): string[] {
  const text = stripLiterals(sql);
  const pattern = /\b(?:from|join)\s+("?[A-Za-z_][\w$.]*"?|\()/gi;
  const found: string[] = [];
  for (const match of text.matchAll(pattern)) {
    const token = match[1] ?? "";
    if (token === "(") continue; // subquery, not a table
    const name = token.replace(/"/g, "");
    if (_WORD.test(name) && !found.includes(name)) found.push(name);
  }
  return found.slice(0, max);
}
