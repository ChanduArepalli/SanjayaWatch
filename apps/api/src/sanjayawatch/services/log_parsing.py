"""Parse web-server log lines into typed rows.

A log format is written the way nginx writes it — ``$remote_addr``, ``[$time_local]``,
``"$request"`` and so on — and compiled to a regex. Known presets cover the common cases; a custom
``log_format`` string can be passed through. Lines that do not match are kept with a ``raw`` value
and ``parsed=False`` so nothing is silently dropped.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import datetime

# nginx's default access formats.
PRESETS: dict[str, str] = {
    "combined": (
        '$remote_addr - $remote_user [$time_local] "$request" '
        '$status $body_bytes_sent "$http_referer" "$http_user_agent"'
    ),
    "common": '$remote_addr - $remote_user [$time_local] "$request" $status $body_bytes_sent',
}

_VAR = re.compile(r"\$([a-z_]+)")

# nginx variable name -> friendly output column.
_RENAME = {
    "http_referer": "referer",
    "http_user_agent": "user_agent",
    "body_bytes_sent": "bytes",
    "time_local": "time",
}
_NUMERIC = {"body_bytes_sent", "bytes_sent", "request_length"}


@dataclass
class ParsedLogs:
    """The result of parsing a batch of lines."""

    columns: list[str]
    rows: list[dict[str, object]]
    parsed: int = 0
    unparsed: int = 0
    total: int = field(default=0)


def compile_format(fmt: str) -> re.Pattern[str]:
    """Compile a log-format string (nginx style) into an anchored regex with one named group per
    ``$variable``. The pattern for each variable depends on its delimiters: quoted values stop at
    the next quote, bracketed values at the closing bracket, ``$status`` is three digits, byte
    counts are digits or ``-``, everything else is a run of non-spaces."""
    out: list[str] = []
    pos = 0
    for match in _VAR.finditer(fmt):
        literal = fmt[pos : match.start()]
        out.append(re.escape(literal))
        name = match.group(1)
        prev = literal[-1] if literal else ""
        if prev == '"':
            pattern = r'[^"]*'
        elif prev == "[":
            pattern = r"[^\]]+"
        elif name == "status":
            pattern = r"\d{3}"
        elif name in _NUMERIC:
            pattern = r"\d+|-"
        else:
            pattern = r"\S*"
        out.append(f"(?P<{name}>{pattern})")
        pos = match.end()
    out.append(re.escape(fmt[pos:]))
    return re.compile("^" + "".join(out) + "$")


def _columns_for(fmt: str) -> list[str]:
    """The output columns a format produces, in order, after renaming and splitting ``$request``."""
    cols: list[str] = []
    for match in _VAR.finditer(fmt):
        name = match.group(1)
        if name == "request":
            cols += ["method", "path", "protocol"]
            continue
        cols.append(_RENAME.get(name, name))
    return cols


def _to_int(value: str | None) -> int | None:
    if value is None or value in ("", "-"):
        return None
    try:
        return int(value)
    except ValueError:
        return None


def _parse_time(value: str | None) -> str | None:
    """nginx ``$time_local`` is ``10/Oct/2000:13:55:36 -0700``; return ISO-8601, or the original
    string if it does not parse."""
    if not value:
        return None
    try:
        return datetime.strptime(value, "%d/%b/%Y:%H:%M:%S %z").isoformat()
    except ValueError:
        return value


def _normalise(groups: dict[str, str]) -> dict[str, object]:
    row: dict[str, object] = {}
    for name, raw in groups.items():
        if name == "request":
            parts = raw.split(" ")
            row["method"] = parts[0] if len(parts) >= 1 and parts[0] else None
            row["path"] = parts[1] if len(parts) >= 2 else None
            row["protocol"] = parts[2] if len(parts) >= 3 else None
        elif name == "time_local":
            row["time"] = _parse_time(raw)
        elif name in ("body_bytes_sent", "bytes_sent", "request_length"):
            row[_RENAME.get(name, name)] = _to_int(raw)
        elif name == "status":
            row["status"] = _to_int(raw)
        else:
            row[_RENAME.get(name, name)] = None if raw == "-" else raw
    return row


def resolve_format(name_or_pattern: str) -> str:
    """A preset name resolves to its format string; anything else is treated as a format string."""
    return PRESETS.get(name_or_pattern, name_or_pattern)


def parse_lines(fmt: str, lines: list[str]) -> ParsedLogs:
    """Parse lines with a preset name or a format string. Unparsed lines get
    ``{raw, parsed=False}``; parsed lines get the typed columns plus ``parsed=True``."""
    resolved = resolve_format(fmt)
    pattern = compile_format(resolved)
    columns = [*_columns_for(resolved), "parsed", "raw"]
    rows: list[dict[str, object]] = []
    parsed = 0
    unparsed = 0
    for line in lines:
        stripped = line.rstrip("\n")
        if stripped == "":
            continue
        match = pattern.match(stripped)
        if match is None:
            rows.append({"parsed": False, "raw": stripped})
            unparsed += 1
            continue
        row = _normalise(match.groupdict())
        row["parsed"] = True
        row["raw"] = stripped
        rows.append(row)
        parsed += 1
    return ParsedLogs(
        columns=columns,
        rows=rows,
        parsed=parsed,
        unparsed=unparsed,
        total=parsed + unparsed,
    )
