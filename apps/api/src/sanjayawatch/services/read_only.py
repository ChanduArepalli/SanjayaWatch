"""Reject any statement that is not a read, before it reaches the database.

This is a second line of defence. The first is that every query runs inside a PostgreSQL
*read-only transaction* (`default_transaction_read_only` on the session and `transaction(readonly=
True)` per run), which the database itself enforces — INSERT, UPDATE, DELETE, DDL and data-modifying
CTEs all fail there. This guard adds a fast, clear rejection *before* a connection is opened, so a
mistaken write never touches the monitored database and the person sees "read-only" rather than a
raw database error.

Only these may start a statement: SELECT, WITH, TABLE, VALUES, SHOW, EXPLAIN. On top of that, a
write or administrative keyword anywhere in the statement is refused, which catches the two ways a
write hides under an allowed leading word: a data-modifying CTE (`WITH x AS (DELETE …) …`) and
`SELECT … INTO new_table`. Comments and string, dollar-quoted and identifier literals are stripped
first, so a value or a quoted column name never trips the guard.
"""

import re
from http import HTTPStatus

from sanjayawatch.core.errors import AppError

ALLOWED_LEADING = frozenset({"SELECT", "WITH", "TABLE", "VALUES", "SHOW", "EXPLAIN"})
FORBIDDEN = frozenset(
    {
        "INSERT",
        "UPDATE",
        "DELETE",
        "MERGE",
        "TRUNCATE",
        "INTO",
        "CREATE",
        "ALTER",
        "DROP",
        "RENAME",
        "GRANT",
        "REVOKE",
        "COPY",
        "CALL",
        "DO",
        "VACUUM",
        "REINDEX",
        "CLUSTER",
        "REFRESH",
        "LOCK",
        "SET",
        "RESET",
        "DISCARD",
        "NOTIFY",
        "LISTEN",
        "UNLISTEN",
        "SECURITY",
        "EXECUTE",
        "PREPARE",
        "DEALLOCATE",
        "CHECKPOINT",
        "IMPORT",
    }
)
_WORD = re.compile(r"[A-Za-z_][A-Za-z0-9_]*")
_DOLLAR_OPEN = re.compile(r"\$([A-Za-z_][A-Za-z0-9_]*)?\$")


def strip_literals(sql: str) -> str:
    """Return the SQL with comments and quoted spans removed, so only code words remain."""
    out: list[str] = []
    i = 0
    n = len(sql)
    while i < n:
        two = sql[i : i + 2]
        char = sql[i]
        if two == "--":
            end = sql.find("\n", i)
            i = n if end == -1 else end
        elif two == "/*":
            depth = 1
            i += 2
            while i < n and depth > 0:
                if sql[i : i + 2] == "/*":
                    depth += 1
                    i += 2
                elif sql[i : i + 2] == "*/":
                    depth -= 1
                    i += 2
                else:
                    i += 1
        elif char in "'\"":
            i += 1
            while i < n:
                if sql[i] == char:
                    if i + 1 < n and sql[i + 1] == char:  # doubled quote escapes itself
                        i += 2
                        continue
                    i += 1
                    break
                i += 1
            out.append(" ")
        elif char == "$":
            match = _DOLLAR_OPEN.match(sql, i)
            if match is not None:
                close = sql.find(match.group(0), match.end())
                i = n if close == -1 else close + len(match.group(0))
                out.append(" ")
            else:
                out.append(char)
                i += 1
        else:
            out.append(char)
            i += 1
    return "".join(out)


def assert_read_only(sql: str) -> None:
    """Raise AppError unless `sql` is a single read-only statement."""
    words = [word.upper() for word in _WORD.findall(strip_literals(sql))]
    if not words:
        raise AppError(
            status=HTTPStatus.UNPROCESSABLE_ENTITY,
            code="connections.empty_query",
            title="The query is empty",
        )
    leading = words[0]
    if leading not in ALLOWED_LEADING:
        raise AppError(
            status=HTTPStatus.BAD_REQUEST,
            code="connections.write_rejected",
            title="SanjayaWatch runs read-only queries only",
            detail=(
                f"A statement cannot start with '{leading}'. Allowed: "
                "SELECT, WITH, TABLE, VALUES, SHOW, EXPLAIN."
            ),
        )
    hit = next((word for word in words if word in FORBIDDEN), None)
    if hit is not None:
        raise AppError(
            status=HTTPStatus.BAD_REQUEST,
            code="connections.write_rejected",
            title="SanjayaWatch runs read-only queries only",
            detail=(
                f"'{hit}' is a write or administrative keyword. If it is a column name, quote it "
                '("'
                f"{hit.lower()}"
                '").'
            ),
        )
