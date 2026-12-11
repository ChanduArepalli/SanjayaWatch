"""SQL variables, Metabase-style.

`{{name}}` marks a value supplied when the query runs. `[[ ... ]]` marks an optional clause, kept
only when every variable inside it has a value. Values are never written into the SQL text: each
variable becomes a positional parameter (`$1::numeric`) and is sent separately to the database.
"""

import re
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from http import HTTPStatus
from typing import Literal

from sanjayawatch.core.errors import AppError

VariableType = Literal["text", "number", "date", "timestamp"]
type Value = str | Decimal | date | datetime
type RawValue = str | int | float | None

_VARIABLE = re.compile(r"\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}")
_SNIPPET = re.compile(
    r"\{\{\s*snippet:\s*([A-Za-z_][A-Za-z0-9_]*)\s*(?:\(([^(){}]*)\))?\s*\}\}"
)
# A placeholder inside a snippet body, filled with an identifier the caller passes as
# `{{snippet: name(key=value)}}`. Substituted textually (identifiers can't be bound parameters).
_ARG = re.compile(r"\{\{\s*arg:\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}")
# A SQL identifier, optionally schema- or table-qualified with a single dot (e.g. public.orders,
# o.created). Deliberately strict: snippet args are pasted into the SQL, so only identifiers.
_IDENTIFIER = re.compile(r"^[A-Za-z_][A-Za-z0-9_$]*(\.[A-Za-z_][A-Za-z0-9_$]*)?$")
MAX_IDENTIFIER = 128
_OPTIONAL = re.compile(r"\[\[(.*?)\]\]", re.DOTALL)
_CASTS: dict[VariableType, str] = {
    "text": "text",
    "number": "numeric",
    "date": "date",
    "timestamp": "timestamptz",
}
MAX_TEXT = 1000
MAX_SNIPPET_DEPTH = 10


def snippets_in(sql: str) -> list[str]:
    """Snippet names referenced in `sql`, in order of first use."""
    seen: dict[str, None] = {}
    for match in _SNIPPET.finditer(sql):
        seen.setdefault(match.group(1), None)
    return list(seen)


def _parse_args(name: str, text: str | None) -> dict[str, str]:
    """Parse `key=value, key=value` from a snippet call. Each value must be a plain SQL identifier,
    since it is pasted into the SQL rather than bound as a parameter."""
    if text is None or text.strip() == "":
        return {}
    args: dict[str, str] = {}
    for part in text.split(","):
        key, sep, value = part.partition("=")
        key = key.strip()
        value = value.strip()
        if sep == "" or key == "" or not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", key):
            raise _bad(
                "queries.snippet_arg_invalid",
                "A snippet argument is malformed",
                f"Snippet '{name}' arguments must look like key=value (e.g. table=orders).",
            )
        if len(value) > MAX_IDENTIFIER or _IDENTIFIER.fullmatch(value) is None:
            raise _bad(
                "queries.snippet_arg_invalid",
                "A snippet argument is not a valid identifier",
                f"'{key}' must be a table or column name like orders or o.created, not '{value}'.",
            )
        args[key] = value
    return args


def _apply_args(name: str, body: str, args: dict[str, str]) -> str:
    """Fill `{{arg: key}}` placeholders in a snippet body with the caller's identifiers."""
    missing: list[str] = []

    def fill(match: re.Match[str]) -> str:
        key = match.group(1)
        if key not in args:
            missing.append(key)
            return match.group(0)
        return args[key]

    filled = _ARG.sub(fill, body)
    if missing:
        wanted = ", ".join(dict.fromkeys(missing))
        raise _bad(
            "queries.snippet_arg_missing",
            "A snippet argument is missing",
            f"Snippet '{name}' needs: {wanted}. Call it like {{{{snippet: {name}({wanted}=…)}}}}.",
        )
    return filled


def expand_snippets(sql: str, bodies: dict[str, str], _trail: tuple[str, ...] = ()) -> str:
    """Replace every `{{snippet: name}}` (optionally `name(key=value, …)`) with that snippet's
    body, recursively, filling any `{{arg: key}}` placeholders from the call. A reference to an
    unknown snippet, a cycle, or a bad/missing argument is rejected so a run never loops or
    silently drops a fragment."""
    if len(_trail) > MAX_SNIPPET_DEPTH:
        raise _bad(
            "queries.snippet_too_deep",
            "Snippets are nested too deeply",
            "A snippet includes another snippet more than 10 levels deep.",
        )

    def replace(match: re.Match[str]) -> str:
        name = match.group(1)
        if name in _trail:
            raise _bad(
                "queries.snippet_cycle",
                "A snippet refers back to itself",
                f"Snippet '{name}' includes itself, directly or through another snippet.",
            )
        body = bodies.get(name)
        if body is None:
            raise _bad(
                "queries.snippet_unknown",
                "A snippet does not exist",
                f"No snippet named '{name}' in this workspace.",
            )
        args = _parse_args(name, match.group(2))
        body = _apply_args(name, body, args)
        return expand_snippets(body, bodies, (*_trail, name))

    return _SNIPPET.sub(replace, sql)


@dataclass(frozen=True)
class Variable:
    name: str
    type: VariableType = "text"
    default: str | None = None
    required: bool = False


@dataclass(frozen=True)
class Rendered:
    sql: str
    args: tuple[Value, ...]


def variables_in(sql: str) -> list[str]:
    """Variable names in order of first use."""
    seen: dict[str, None] = {}
    for match in _VARIABLE.finditer(sql):
        seen.setdefault(match.group(1), None)
    return list(seen)


def _bad(code: str, title: str, detail: str) -> AppError:
    return AppError(status=HTTPStatus.UNPROCESSABLE_ENTITY, code=code, title=title, detail=detail)


def convert(variable: Variable, raw: RawValue) -> Value | None:
    """Turn a supplied value into the type the variable declares. Empty means no value."""
    if raw is None or (isinstance(raw, str) and raw.strip() == ""):
        return None
    text = str(raw).strip()
    if variable.type == "number":
        try:
            number = Decimal(text)
        except InvalidOperation as exc:
            raise _bad(
                "queries.parameter_invalid",
                "A filter value is not a number",
                f"'{variable.name}' needs a number.",
            ) from exc
        if not number.is_finite():
            raise _bad(
                "queries.parameter_invalid",
                "A filter value is not a number",
                f"'{variable.name}' needs a finite number.",
            )
        return number
    if variable.type == "date":
        try:
            return date.fromisoformat(text[:10])
        except ValueError as exc:
            raise _bad(
                "queries.parameter_invalid",
                "A filter value is not a date",
                f"'{variable.name}' needs a date like 2026-12-31.",
            ) from exc
    if variable.type == "timestamp":
        try:
            # Accept ISO 8601, with a trailing Z for UTC.
            return datetime.fromisoformat(text.replace("Z", "+00:00"))
        except ValueError as exc:
            raise _bad(
                "queries.parameter_invalid",
                "A filter value is not a timestamp",
                f"'{variable.name}' needs an ISO timestamp like 2026-12-31T09:00:00Z.",
            ) from exc
    if len(text) > MAX_TEXT:
        raise _bad(
            "queries.parameter_invalid",
            "A filter value is too long",
            f"'{variable.name}' is limited to {MAX_TEXT} characters.",
        )
    return text


def render(sql: str, declared: list[Variable], supplied: dict[str, RawValue]) -> Rendered:
    """Resolve optional clauses and replace variables with bound parameters."""
    if "[[" in _OPTIONAL.sub("", sql) or "]]" in _OPTIONAL.sub("", sql):
        raise _bad(
            "queries.template_invalid",
            "Unbalanced [[ ]] in the query",
            "Each optional clause needs a matching [[ and ]], and they cannot be nested.",
        )
    by_name = {v.name: v for v in declared}
    values: dict[str, Value | None] = {}
    for name in variables_in(sql):
        variable = by_name.get(name, Variable(name=name))
        value = convert(variable, supplied.get(name))
        if value is None:
            value = convert(variable, variable.default)
        values[name] = value

    def keep_clause(match: re.Match[str]) -> str:
        inner = match.group(1)
        names = variables_in(inner)
        return inner if names and all(values.get(n) is not None for n in names) else ""

    text = _OPTIONAL.sub(keep_clause, sql)
    positions: dict[str, int] = {}
    args: list[Value] = []

    def bind(match: re.Match[str]) -> str:
        name = match.group(1)
        value = values.get(name)
        if value is None:
            label = name
            raise _bad(
                "queries.parameter_missing",
                "A filter needs a value",
                f"Give '{label}' a value, set a default, or wrap its clause in [[ ]].",
            )
        if name not in positions:
            args.append(value)
            positions[name] = len(args)
        variable = by_name.get(name, Variable(name=name))
        return f"${positions[name]}::{_CASTS[variable.type]}"

    text = _VARIABLE.sub(bind, text)
    for variable in declared:
        if variable.required and values.get(variable.name) is None:
            raise _bad(
                "queries.parameter_missing",
                "A filter needs a value",
                f"'{variable.name}' is required.",
            )
    return Rendered(sql=text, args=tuple(args))
