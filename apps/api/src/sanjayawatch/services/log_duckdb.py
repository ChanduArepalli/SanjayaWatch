"""Write parsed log rows to Parquet under the media directory, and run read-only SQL over a parsed
dataset with DuckDB.

DuckDB is used in-process: a parsed dataset is a single Parquet file. To query it, the file is
loaded into an in-memory table named ``logs``, external file access is then switched off, and only
then does the user's statement run — so a query cannot read any other file. The statement is also
checked by the same pre-flight guard the database explorer uses, so it can only read.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import duckdb

from sanjayawatch.services.log_parsing import ParsedLogs
from sanjayawatch.services.read_only import assert_read_only

# The table every log query selects from.
VIEW = "logs"


def _ident(name: str) -> str:
    return '"' + name.replace('"', '""') + '"'


def _escape(value: str) -> str:
    return value.replace("'", "''")


def _column_type(col: str) -> str:
    if col in ("status", "bytes"):
        return "BIGINT"
    if col == "parsed":
        return "BOOLEAN"
    return "VARCHAR"


def write_parquet(parsed: ParsedLogs, destination: Path) -> int:
    """Write parsed rows to a Parquet file at ``destination`` and return the row count. The columns
    come from the format's column list, so every row has the same shape."""
    destination.parent.mkdir(parents=True, exist_ok=True)
    columns = parsed.columns
    coldefs = ", ".join(f"{_ident(c)} {_column_type(c)}" for c in columns)
    con = duckdb.connect()
    try:
        # Column names come from the fixed parser set; values are bound via ? placeholders.
        con.execute(f"create table t ({coldefs})")
        if parsed.rows:
            con.executemany(
                f"insert into t values ({', '.join('?' for _ in columns)})",  # noqa: S608
                [[row.get(col) for col in columns] for row in parsed.rows],
            )
        con.execute(f"copy t to '{_escape(str(destination))}' (format parquet)")
    finally:
        con.close()
    return len(parsed.rows)


def query_dataset(parquet_path: Path, sql: str, *, row_cap: int = 10_000) -> dict[str, Any]:
    """Run a read-only SQL query over a dataset's Parquet file, exposed as the table ``logs``.
    Returns ``{columns, rows}``; the row count is capped."""
    assert_read_only(sql)
    con = duckdb.connect(database=":memory:")
    try:
        # Load the dataset while file access is allowed, then lock it down before the user's query
        # so the statement cannot reach any other file.
        # Fixed table name; the parquet path is escaped. External access is cut right after.
        con.execute(
            f"create table {VIEW} as "  # noqa: S608
            f"select * from read_parquet('{_escape(str(parquet_path))}')"
        )
        con.execute("set enable_external_access = false")
        con.execute("set lock_configuration = true")
        cursor = con.execute(sql)
        names = [d[0] for d in cursor.description] if cursor.description else []
        rows = [list(r) for r in cursor.fetchmany(row_cap)]
    finally:
        con.close()
    return {"columns": names, "rows": rows}
