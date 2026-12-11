from pathlib import Path

import pytest

from sanjayawatch.core.errors import AppError
from sanjayawatch.services.log_duckdb import query_dataset, write_parquet
from sanjayawatch.services.log_parsing import compile_format, parse_lines

COMBINED_LINE = (
    '192.0.2.10 - alice [10/Oct/2000:13:55:36 -0700] "GET /items?id=7 HTTP/1.1" '
    '200 2326 "https://ref.example" "Mozilla/5.0"'
)


def test_combined_line_parses_into_typed_columns() -> None:
    result = parse_lines("combined", [COMBINED_LINE])
    assert result.parsed == 1 and result.unparsed == 0
    row = result.rows[0]
    assert row["remote_addr"] == "192.0.2.10"
    assert row["remote_user"] == "alice"
    assert row["method"] == "GET"
    assert row["path"] == "/items?id=7"
    assert row["protocol"] == "HTTP/1.1"
    assert row["status"] == 200  # typed int
    assert row["bytes"] == 2326  # body_bytes_sent renamed + typed
    assert row["referer"] == "https://ref.example"
    assert row["user_agent"] == "Mozilla/5.0"
    assert str(row["time"]).startswith("2000-10-10T13:55:36")
    assert row["parsed"] is True


def test_dash_values_become_none() -> None:
    line = '192.0.2.1 - - [10/Oct/2000:13:55:36 -0700] "GET / HTTP/1.1" 404 - "-" "-"'
    row = parse_lines("combined", [line]).rows[0]
    assert row["remote_user"] is None
    assert row["bytes"] is None
    assert row["referer"] is None


def test_unparsed_line_is_kept_not_dropped() -> None:
    result = parse_lines("combined", ["this is not a log line"])
    assert result.parsed == 0 and result.unparsed == 1
    assert result.rows[0] == {"parsed": False, "raw": "this is not a log line"}


def test_custom_format_builds_columns() -> None:
    result = parse_lines('$remote_addr "$request" $status', ['10.0.0.1 "GET /x HTTP/1.1" 500'])
    assert "method" in result.columns and "status" in result.columns
    assert result.rows[0]["status"] == 500
    assert result.rows[0]["path"] == "/x"


def test_compile_format_is_anchored() -> None:
    pattern = compile_format("$remote_addr $status")
    assert pattern.match("10.0.0.1 200") is not None
    assert pattern.match("10.0.0.1 200 extra") is None


def test_write_and_query_roundtrip(tmp_path: Path) -> None:
    parsed = parse_lines("combined", [COMBINED_LINE, COMBINED_LINE])
    dest = tmp_path / "ds.parquet"
    assert write_parquet(parsed, dest) == 2
    out = query_dataset(dest, "select status, count(*) as n from logs group by status")
    assert out["columns"] == ["status", "n"]
    assert out["rows"] == [[200, 2]]


def test_query_rejects_writes(tmp_path: Path) -> None:
    parsed = parse_lines("combined", [COMBINED_LINE])
    dest = tmp_path / "ds.parquet"
    write_parquet(parsed, dest)
    with pytest.raises(AppError):
        query_dataset(dest, "delete from logs")


def test_query_cannot_read_other_files(tmp_path: Path) -> None:
    parsed = parse_lines("combined", [COMBINED_LINE])
    dest = tmp_path / "ds.parquet"
    write_parquet(parsed, dest)
    secret = tmp_path / "secret.csv"
    secret.write_text("a,b\n1,2\n")
    # External file access is off during the user query, so reading another file must fail.
    with pytest.raises(Exception):  # noqa: B017 - duckdb raises its own error type
        query_dataset(dest, f"select * from read_csv_auto('{secret}')")  # noqa: S608
