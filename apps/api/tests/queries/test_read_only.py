import pytest

from sanjayawatch.core.errors import AppError
from sanjayawatch.services.read_only import assert_read_only, strip_literals


@pytest.mark.parametrize(
    "sql",
    [
        "select 1",
        "SELECT * FROM orders WHERE status = $1::text",
        "with t as (select 1 n) select * from t",
        "select 'delete from x' as note",
        "select count(*) /* insert into y */ from t",
        "explain select * from t",
        "select a from t order by a fetch first 10 rows only",
        "table orders",
        "values (1), (2)",
        "show server_version",
        "select grouping(a) from t group by grouping sets ((a))",
    ],
)
def test_reads_pass(sql: str) -> None:
    assert_read_only(sql)


@pytest.mark.parametrize(
    ("sql", "code"),
    [
        ("delete from orders", "connections.write_rejected"),
        ("update orders set x = 1", "connections.write_rejected"),
        ("insert into t values (1)", "connections.write_rejected"),
        ("drop table t", "connections.write_rejected"),
        ("with x as (delete from t returning *) select * from x", "connections.write_rejected"),
        ("select * into new_t from t", "connections.write_rejected"),
        ("select * from t for update", "connections.write_rejected"),
        ("truncate t", "connections.write_rejected"),
        ("copy t to stdout", "connections.write_rejected"),
        ("set statement_timeout = 0", "connections.write_rejected"),
        ("grant select on t to bob", "connections.write_rejected"),
        ("   ", "connections.empty_query"),
        ("-- just a comment", "connections.empty_query"),
    ],
)
def test_writes_are_blocked(sql: str, code: str) -> None:
    with pytest.raises(AppError) as error:
        assert_read_only(sql)
    assert error.value.code == code


def test_literals_and_comments_do_not_trip_the_guard() -> None:
    assert_read_only("select 'drop table orders' as x, $$delete$$ as y")
    assert_read_only('select 1 as "update"')  # quoted identifier


def test_strip_literals_removes_quoted_and_commented_spans() -> None:
    stripped = strip_literals("select 'a' /* b */ -- c\n, $$d$$")
    assert "a" not in stripped
    assert "b" not in stripped
    assert "d" not in stripped
    assert "select" in stripped
