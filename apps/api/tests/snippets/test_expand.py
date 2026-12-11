"""Unit tests for {{snippet: name}} expansion."""

import pytest

from sanjayawatch.core.errors import AppError
from sanjayawatch.services.sql_template import expand_snippets, snippets_in


def test_lists_snippet_names_in_order() -> None:
    assert snippets_in("select {{snippet: cols}} from {{snippet: tbl}}") == ["cols", "tbl"]


def test_expands_and_nests() -> None:
    bodies = {"cols": "id, {{snippet: name_cols}}", "name_cols": "first_name, last_name"}
    assert expand_snippets("select {{snippet: cols}}", bodies) == "select id, first_name, last_name"


def test_unknown_snippet_is_rejected() -> None:
    with pytest.raises(AppError) as exc:
        expand_snippets("select {{snippet: missing}}", {})
    assert exc.value.code == "queries.snippet_unknown"


def test_direct_cycle_is_rejected() -> None:
    with pytest.raises(AppError) as exc:
        expand_snippets("{{snippet: a}}", {"a": "{{snippet: a}}"})
    assert exc.value.code == "queries.snippet_cycle"


def test_indirect_cycle_is_rejected() -> None:
    with pytest.raises(AppError) as exc:
        expand_snippets("{{snippet: a}}", {"a": "{{snippet: b}}", "b": "{{snippet: a}}"})
    assert exc.value.code == "queries.snippet_cycle"


def test_variables_are_left_for_the_renderer() -> None:
    # A snippet body may carry its own {{variable}}; expansion must not touch it.
    assert expand_snippets("{{snippet: f}}", {"f": "amount > {{min}}"}) == "amount > {{min}}"


def test_arg_placeholders_are_filled_from_the_call() -> None:
    bodies = {"src": "from {{arg: table}} where {{arg: ts}} >= current_date"}
    out = expand_snippets("select 1 {{snippet: src(table=orders, ts=created)}}", bodies)
    assert out == "select 1 from orders where created >= current_date"


def test_arg_accepts_qualified_identifier() -> None:
    bodies = {"src": "from {{arg: t}}"}
    assert expand_snippets("{{snippet: src(t=public.orders)}}", bodies) == "from public.orders"


def test_same_snippet_reused_with_different_args() -> None:
    bodies = {"col": "max({{arg: c}})"}
    out = expand_snippets("{{snippet: col(c=a)}}, {{snippet: col(c=b)}}", bodies)
    assert out == "max(a), max(b)"


def test_missing_arg_is_rejected() -> None:
    with pytest.raises(AppError) as exc:
        expand_snippets("{{snippet: src}}", {"src": "from {{arg: table}}"})
    assert exc.value.code == "queries.snippet_arg_missing"


def test_non_identifier_arg_is_rejected() -> None:
    # Args are pasted into SQL, so anything but a plain identifier (here, an injection attempt)
    # must be refused.
    body = {"src": "{{arg: table}}"}
    with pytest.raises(AppError) as exc:
        expand_snippets("{{snippet: src(table=orders;drop table users)}}", body)
    assert exc.value.code == "queries.snippet_arg_invalid"


def test_malformed_arg_list_is_rejected() -> None:
    with pytest.raises(AppError) as exc:
        expand_snippets("{{snippet: src(table)}}", {"src": "{{arg: table}}"})
    assert exc.value.code == "queries.snippet_arg_invalid"


def test_snippets_in_lists_names_with_args() -> None:
    assert snippets_in("{{snippet: a(table=x)}} {{snippet: b}}") == ["a", "b"]
