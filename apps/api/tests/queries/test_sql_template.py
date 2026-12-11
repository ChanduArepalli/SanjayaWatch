from datetime import date
from decimal import Decimal

import pytest

from sanjayawatch.core.errors import AppError
from sanjayawatch.services.sql_template import Variable, render, variables_in


def test_variables_are_found_in_order_without_duplicates() -> None:
    sql = "select * from t where a = {{ status }} and b > {{min}} or a = {{status}}"
    assert variables_in(sql) == ["status", "min"]


def test_values_are_bound_never_written_into_the_sql() -> None:
    rendered = render(
        "select * from orders where status = {{status}}",
        [],
        {"status": "paid'; drop table orders; --"},
    )
    assert rendered.sql == "select * from orders where status = $1::text"
    assert rendered.args == ("paid'; drop table orders; --",)


def test_same_variable_twice_uses_one_parameter() -> None:
    rendered = render("select {{x}}, {{x}}", [], {"x": "a"})
    assert rendered.sql == "select $1::text, $1::text"


def test_types_cast_and_convert() -> None:
    rendered = render(
        "select {{n}}, {{d}}",
        [Variable("n", "number"), Variable("d", "date")],
        {"n": "12.5", "d": "2026-12-31"},
    )
    assert rendered.sql == "select $1::numeric, $2::date"
    assert rendered.args == (Decimal("12.5"), date(2026, 12, 31))


def test_optional_clause_is_dropped_without_a_value_and_kept_with_one() -> None:
    sql = "select * from orders where true [[and channel = {{channel}}]]"
    assert render(sql, [], {}).sql == "select * from orders where true "
    kept = render(sql, [], {"channel": "web"})
    assert kept.sql == "select * from orders where true and channel = $1::text"


def test_default_applies_when_no_value_is_given() -> None:
    rendered = render("select {{n}}", [Variable("n", "number", default="7")], {"n": ""})
    assert rendered.args == (Decimal(7),)


def test_missing_value_outside_an_optional_clause_is_explained() -> None:
    with pytest.raises(AppError) as error:
        render("select {{status}}", [], {})
    assert error.value.code == "queries.parameter_missing"


def test_bad_number_is_rejected() -> None:
    with pytest.raises(AppError) as error:
        render("select {{n}}", [Variable("n", "number")], {"n": "ten"})
    assert error.value.code == "queries.parameter_invalid"


def test_unbalanced_optional_clause_is_rejected() -> None:
    with pytest.raises(AppError) as error:
        render("select 1 [[and x = {{x}}", [], {"x": "a"})
    assert error.value.code == "queries.template_invalid"


def test_timestamp_variable_binds_as_timestamptz() -> None:
    from sanjayawatch.services.sql_template import Variable, render

    rendered = render(
        "select * from events where at >= {{since}}",
        [Variable(name="since", type="timestamp")],
        {"since": "2026-12-31T09:00:00Z"},
    )
    assert rendered.sql == "select * from events where at >= $1::timestamptz"
    assert len(rendered.args) == 1
