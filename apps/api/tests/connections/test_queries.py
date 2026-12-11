from httpx import AsyncClient
from sqlmodel import col, select
from sqlmodel.ext.asyncio.session import AsyncSession

from sanjayawatch.models import QueryRun
from tests.conftest import Api


def _queries(workspace: str, environment: str) -> str:
    return f"/api/v1/workspaces/{workspace}/environments/{environment}/queries"


async def test_query_returns_columns_and_chart_ready_values(client: AsyncClient, api: Api) -> None:
    workspace, environment, _ = await api.connected_workspace()
    sql = (
        "select 7 as n, 1.50::numeric as amount, 'a' as label, true as flag, null::text as empty,"
        " timestamptz '2026-01-02 03:04:05+00' as at"
    )

    response = await client.post(_queries(workspace, environment), json={"sql": sql})

    assert response.status_code == 200, response.text
    body = response.json()
    assert [c["name"] for c in body["columns"]] == ["n", "amount", "label", "flag", "empty", "at"]
    assert [c["type"] for c in body["columns"]][:3] == ["int4", "numeric", "text"]
    assert body["rows"] == [[7, 1.5, "a", True, None, "2026-01-02T03:04:05+00:00"]]
    assert body["row_count"] == 1
    assert body["truncated"] is False
    assert body["source"]["name"] == "main-db"


async def test_results_are_capped(client: AsyncClient, api: Api) -> None:
    workspace, environment, _ = await api.connected_workspace()

    response = await client.post(
        _queries(workspace, environment), json={"sql": "select generate_series(1, 500)"}
    )

    body = response.json()
    assert body["row_count"] == 50
    assert body["truncated"] is True


async def test_writes_are_rejected_before_reaching_the_database(
    client: AsyncClient, api: Api
) -> None:
    workspace, environment, _ = await api.connected_workspace()
    writes = [
        "create table sw_should_not_exist (i int)",
        "delete from orders",
        "update orders set amount = 0",
        "insert into orders (amount) values (1)",
        "drop table orders",
        "truncate orders",
        "with gone as (delete from orders returning *) select * from gone",
        "select * into copy_of_orders from orders",
        "select * from orders for update",
        "set statement_timeout = 0",
    ]
    for sql in writes:
        response = await client.post(_queries(workspace, environment), json={"sql": sql})
        assert response.status_code == 400, sql
        assert response.json()["code"] == "connections.write_rejected", sql


async def test_a_rejected_write_is_audited(
    client: AsyncClient, api: Api, session: AsyncSession
) -> None:
    workspace, environment, _ = await api.connected_workspace()
    await client.post(_queries(workspace, environment), json={"sql": "delete from orders"})

    run = (await session.exec(select(QueryRun).order_by(col(QueryRun.id)))).all()[-1]

    assert run.status == "failed"
    assert run.error_code == "connections.write_rejected"


async def test_read_shapes_are_allowed(client: AsyncClient, api: Api) -> None:
    workspace, environment, _ = await api.connected_workspace()
    reads = [
        "with t as (select generate_series(1, 3) n) select sum(n) from t",
        "select 'delete me' as note",
        "select count(*) /* delete */ from pg_class",
        "table pg_tables",
        "values (1), (2)",
        "explain select 1",
    ]
    for sql in reads:
        response = await client.post(_queries(workspace, environment), json={"sql": sql})
        assert response.status_code == 200, (sql, response.text)


async def test_several_statements_in_one_call_are_rejected(client: AsyncClient, api: Api) -> None:
    workspace, environment, _ = await api.connected_workspace()

    response = await client.post(
        _queries(workspace, environment), json={"sql": "select 1; select 2"}
    )

    assert response.status_code == 400
    assert response.json()["code"] == "connections.query_failed"


async def test_slow_queries_time_out(client: AsyncClient, api: Api) -> None:
    workspace, environment, _ = await api.connected_workspace()

    response = await client.post(
        _queries(workspace, environment), json={"sql": "select pg_sleep(5)"}
    )

    assert response.status_code == 504
    assert response.json()["code"] == "connections.query_timeout"


async def test_query_without_a_primary_database_explains_what_to_do(
    client: AsyncClient, api: Api
) -> None:
    workspace = await api.workspace()
    environment = await api.environment(workspace, "Prod")

    response = await client.post(_queries(workspace, environment), json={"sql": "select 1"})

    assert response.status_code == 404
    assert response.json()["code"] == "connections.no_primary"


async def test_named_source_not_connected_in_environment(client: AsyncClient, api: Api) -> None:
    workspace, _prod, source = await api.connected_workspace()
    staging = await api.environment(workspace, "Staging")

    response = await client.post(
        _queries(workspace, staging), json={"sql": "select 1", "source_id": source}
    )

    assert response.status_code == 404
    assert response.json()["code"] == "connections.not_connected"


async def test_every_query_is_audited_without_its_text(
    client: AsyncClient, api: Api, session: AsyncSession
) -> None:
    workspace, environment, _ = await api.connected_workspace()
    await client.post(_queries(workspace, environment), json={"sql": "select 'visible-marker'"})
    await client.post(_queries(workspace, environment), json={"sql": "select nope from nowhere"})

    runs = (await session.exec(select(QueryRun).order_by(col(QueryRun.id)))).all()

    assert [(run.status, run.origin, run.row_count) for run in runs] == [
        ("ok", "explorer", 1),
        ("failed", "explorer", 0),
    ]
    assert runs[1].error_code == "connections.query_failed"
    assert all(len(run.query_hash) == 64 for run in runs)


async def test_schema_lists_tables_and_columns(client: AsyncClient, api: Api) -> None:
    workspace, environment, source = await api.connected_workspace()

    response = await client.get(
        f"/api/v1/workspaces/{workspace}/environments/{environment}/connections/{source}/schema"
    )

    assert response.status_code == 200, response.text
    tables = {table["name"]: table for table in response.json()["tables"]}
    assert tables["workspaces"]["schema_name"] == "public"
    assert {"name": "slug", "type": "character varying", "is_nullable": False} in tables[
        "workspaces"
    ]["columns"]
