from httpx import AsyncClient, Response

from tests.conftest import Api


async def _question(client: AsyncClient, workspace: str, **overrides: object) -> dict[str, object]:
    body: dict[str, object] = {"name": "Orders per day", "query": "select 1 as day, 10 as orders"}
    response = await client.post(f"/api/v1/workspaces/{workspace}/questions", json=body | overrides)
    assert response.status_code == 201, response.text
    created: dict[str, object] = response.json()
    return created


async def _dashboard(client: AsyncClient, workspace: str) -> tuple[str, str]:
    response = await client.post(f"/api/v1/workspaces/{workspace}/dashboards", json={"name": "Ops"})
    assert response.status_code == 201, response.text
    body = response.json()
    return body["id"], body["pages"][0]["id"]


async def test_question_keeps_query_chart_and_refresh_interval(
    client: AsyncClient, api: Api
) -> None:
    workspace = await api.workspace()

    question = await _question(
        client,
        workspace,
        refresh_seconds=30,
        visualisation={"type": "line", "x": "day", "y": ["orders"], "unit": "orders"},
    )

    assert question["refresh_seconds"] == 30
    assert question["source_id"] is None
    assert question["visualisation"] == {
        "type": "line",
        "x": "day",
        "y": ["orders"],
        "series": None,
        "stacked": False,
        "unit": "orders",
        "decimals": None,
        "column_groups": [],
        "stack_labels": True,
        "composite_columns": [],
        "image_columns": [],
        "badge_columns": [],
        "copy_columns": [],
        "column_order": [],
        "row_detail": None,
        "conditional_rules": [],
    }


async def test_refresh_interval_has_a_floor(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()

    response = await client.post(
        f"/api/v1/workspaces/{workspace}/questions",
        json={"name": "Too eager", "query": "select 1", "refresh_seconds": 2},
    )

    assert response.status_code == 422
    assert response.json()["code"] == "dashboards.refresh_too_frequent"


async def test_refresh_can_be_changed_and_switched_off(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()
    question = await _question(client, workspace, refresh_seconds=30)
    url = f"/api/v1/workspaces/{workspace}/questions/{question['id']}"

    assert (await client.patch(url, json={"refresh_seconds": 10})).json()["refresh_seconds"] == 10
    assert (await client.patch(url, json={"name": "Renamed"})).json()["refresh_seconds"] == 10
    assert (await client.patch(url, json={"refresh_seconds": None})).json()[
        "refresh_seconds"
    ] is None


async def test_running_a_question_returns_data_with_its_chart_settings(
    client: AsyncClient, api: Api
) -> None:
    workspace, environment, _ = await api.connected_workspace()
    question = await _question(
        client, workspace, refresh_seconds=15, visualisation={"type": "bar", "x": "day"}
    )

    response = await client.post(
        f"/api/v1/workspaces/{workspace}/environments/{environment}/questions/{question['id']}/run"
    )

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["rows"] == [[1, 10]]
    assert body["refresh_seconds"] == 15
    assert body["visualisation"]["type"] == "bar"
    assert body["question_id"] == question["id"]
    assert body["fetched_at"]


async def test_same_question_reads_each_environments_own_database(
    client: AsyncClient, api: Api
) -> None:
    workspace, prod, source = await api.connected_workspace()
    staging = await api.environment(workspace, "Staging")
    await api.connect(workspace, staging, source, database="postgres")
    question = await _question(
        client, workspace, query="select current_database() as db", source_id=source
    )

    async def run(environment: str) -> str:
        response = await client.post(
            f"/api/v1/workspaces/{workspace}/environments/{environment}"
            f"/questions/{question['id']}/run"
        )
        assert response.status_code == 200, response.text
        return str(response.json()["rows"][0][0])

    assert await run(prod) == api.target.database
    assert await run(staging) == "postgres"


async def test_dashboard_holds_question_and_text_cards_on_pages(
    client: AsyncClient, api: Api
) -> None:
    workspace = await api.workspace()
    question = await _question(client, workspace)
    dashboard, page = await _dashboard(client, workspace)
    cards = f"/api/v1/workspaces/{workspace}/dashboards/{dashboard}/pages/{page}/cards"

    chart = await client.post(
        cards,
        json={
            "question_id": question["id"],
            "title": "Orders",
            "layout": {"x": 0, "y": 0, "w": 8, "h": 5},
            "visualisation": {"type": "area", "x": "day", "y": ["orders"]},
        },
    )
    note = await client.post(
        cards, json={"body": "Numbers refresh every minute.", "layout": {"x": 8, "w": 4}}
    )
    assert chart.status_code == 201, chart.text
    assert note.status_code == 201, note.text

    tree = (await client.get(f"/api/v1/workspaces/{workspace}/dashboards/{dashboard}")).json()

    assert [p["name"] for p in tree["pages"]] == ["Overview"]
    by_id = {card["id"]: card for card in tree["pages"][0]["cards"]}
    assert by_id[chart.json()["id"]]["question_id"] == question["id"]
    assert by_id[chart.json()["id"]]["layout"] == {"x": 0, "y": 0, "w": 8, "h": 5}
    assert by_id[chart.json()["id"]]["visualisation"]["type"] == "area"
    assert by_id[note.json()["id"]]["question_id"] is None
    assert by_id[note.json()["id"]]["body"] == "Numbers refresh every minute."


async def test_card_needs_exactly_one_of_question_or_text(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()
    question = await _question(client, workspace)
    dashboard, page = await _dashboard(client, workspace)
    cards = f"/api/v1/workspaces/{workspace}/dashboards/{dashboard}/pages/{page}/cards"

    assert (await client.post(cards, json={})).status_code == 422
    both = await client.post(cards, json={"question_id": question["id"], "body": "x"})
    assert both.status_code == 422


async def test_card_must_fit_the_grid(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()
    dashboard, page = await _dashboard(client, workspace)
    cards = f"/api/v1/workspaces/{workspace}/dashboards/{dashboard}/pages/{page}/cards"

    response = await client.post(cards, json={"body": "wide", "layout": {"x": 8, "w": 6}})

    assert response.status_code == 422


async def test_layout_of_a_page_is_saved_in_one_call(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()
    dashboard, page = await _dashboard(client, workspace)
    base = f"/api/v1/workspaces/{workspace}/dashboards/{dashboard}/pages/{page}"
    first = (await client.post(f"{base}/cards", json={"body": "a"})).json()["id"]
    second = (await client.post(f"{base}/cards", json={"body": "b"})).json()["id"]

    response = await client.put(
        f"{base}/layout",
        json={
            "items": [
                {"card_id": first, "layout": {"x": 6, "y": 0, "w": 6, "h": 3}},
                {"card_id": second, "layout": {"x": 0, "y": 0, "w": 6, "h": 3}},
            ]
        },
    )

    assert response.status_code == 200, response.text
    layouts = {card["id"]: card["layout"] for card in response.json()["cards"]}
    assert layouts[first] == {"x": 6, "y": 0, "w": 6, "h": 3}
    assert layouts[second] == {"x": 0, "y": 0, "w": 6, "h": 3}


async def test_question_in_use_cannot_be_deleted(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()
    question = await _question(client, workspace)
    dashboard, page = await _dashboard(client, workspace)
    await client.post(
        f"/api/v1/workspaces/{workspace}/dashboards/{dashboard}/pages/{page}/cards",
        json={"question_id": question["id"]},
    )

    response = await client.delete(f"/api/v1/workspaces/{workspace}/questions/{question['id']}")

    assert response.status_code == 409
    still_there = await client.get(f"/api/v1/workspaces/{workspace}/questions/{question['id']}")
    assert still_there.status_code == 200


async def test_pages_can_be_added_but_the_last_one_stays(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()
    dashboard, first = await _dashboard(client, workspace)
    pages = f"/api/v1/workspaces/{workspace}/dashboards/{dashboard}/pages"

    second = await client.post(pages, json={"name": "Errors"})
    assert second.status_code == 201
    assert second.json()["position"] == 1

    assert (await client.delete(f"{pages}/{first}")).status_code == 204
    last = await client.delete(f"{pages}/{second.json()['id']}")
    assert last.status_code == 409
    assert last.json()["code"] == "dashboards.last_page"


async def test_card_of_another_page_is_not_found(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()
    dashboard, first = await _dashboard(client, workspace)
    pages = f"/api/v1/workspaces/{workspace}/dashboards/{dashboard}/pages"
    second = (await client.post(pages, json={"name": "Errors"})).json()["id"]
    card = (await client.post(f"{pages}/{first}/cards", json={"body": "a"})).json()["id"]

    response = await client.patch(f"{pages}/{second}/cards/{card}", json={"title": "moved"})

    assert response.status_code == 404


async def test_card_moves_to_another_page_and_drops_at_the_bottom(
    client: AsyncClient, api: Api
) -> None:
    workspace = await api.workspace()
    dashboard, first = await _dashboard(client, workspace)
    pages = f"/api/v1/workspaces/{workspace}/dashboards/{dashboard}/pages"
    second = (await client.post(pages, json={"name": "Errors"})).json()["id"]
    # One card already on the target page, four rows tall, so the moved card lands below it.
    await client.post(f"{pages}/{second}/cards", json={"body": "top", "layout": {"h": 4}})
    card = (await client.post(f"{pages}/{first}/cards", json={"body": "a"})).json()["id"]

    moved = await client.post(f"{pages}/{first}/cards/{card}/move", json={"page_id": second})

    assert moved.status_code == 200
    assert moved.json()["layout"]["y"] == 4
    # It is gone from the first page and present on the second.
    tree = (await client.get(f"/api/v1/workspaces/{workspace}/dashboards/{dashboard}")).json()
    by_page = {p["id"]: [c["id"] for c in p["cards"]] for p in tree["pages"]}
    assert card not in by_page[first]
    assert card in by_page[second]


async def test_card_cannot_move_to_a_page_of_another_dashboard(
    client: AsyncClient, api: Api
) -> None:
    workspace = await api.workspace()
    dashboard, page = await _dashboard(client, workspace)
    _, other_page = await _dashboard(client, workspace)
    pages = f"/api/v1/workspaces/{workspace}/dashboards/{dashboard}/pages"
    card = (await client.post(f"{pages}/{page}/cards", json={"body": "a"})).json()["id"]

    response = await client.post(
        f"{pages}/{page}/cards/{card}/move", json={"page_id": other_page}
    )

    assert response.status_code == 404


async def _run(
    client: AsyncClient, workspace: str, environment: str, question: str, body: object = None
) -> Response:
    return await client.post(
        f"/api/v1/workspaces/{workspace}/environments/{environment}/questions/{question}/run",
        json=body,
    )


async def test_question_variables_filter_the_result(client: AsyncClient, api: Api) -> None:
    workspace, environment, _ = await api.connected_workspace()
    question = await _question(
        client,
        workspace,
        query=(
            "select n from generate_series(1, 10) n where true"
            " [[and n >= {{min_n}}]] [[and n <= {{max_n}}]]"
        ),
        parameters=[
            {"name": "min_n", "type": "number", "label": "From"},
            {"name": "max_n", "type": "number", "default": "3"},
        ],
    )
    declared = question["parameters"]
    assert isinstance(declared, list)
    assert [p["name"] for p in declared] == ["min_n", "max_n"]

    default = await _run(client, workspace, environment, str(question["id"]))
    assert [r[0] for r in default.json()["rows"]] == [1, 2, 3]

    filtered = await _run(
        client, workspace, environment, str(question["id"]), {"values": {"min_n": 2, "max_n": "5"}}
    )
    assert [r[0] for r in filtered.json()["rows"]] == [2, 3, 4, 5]

    bad = await _run(
        client, workspace, environment, str(question["id"]), {"values": {"min_n": "x"}}
    )
    assert bad.status_code == 422
    assert bad.json()["code"] == "queries.parameter_invalid"


async def test_text_values_cannot_change_the_query(client: AsyncClient, api: Api) -> None:
    workspace, environment, _ = await api.connected_workspace()
    question = await _question(client, workspace, query="select {{name}}::text as echoed")

    response = await _run(
        client,
        workspace,
        environment,
        str(question["id"]),
        {"values": {"name": "x'); select 1; --"}},
    )

    assert response.status_code == 200, response.text
    assert response.json()["rows"] == [["x'); select 1; --"]]


async def test_refreshing_questions_share_one_cached_run(client: AsyncClient, api: Api) -> None:
    workspace, environment, _ = await api.connected_workspace()
    question = await _question(
        client, workspace, query="select clock_timestamp()::text as at", refresh_seconds=30
    )
    qid = str(question["id"])

    first = (await _run(client, workspace, environment, qid)).json()
    second = (await _run(client, workspace, environment, qid)).json()
    fresh = (await _run(client, workspace, environment, qid, {"fresh": True})).json()

    assert first["cached"] is False
    assert second["cached"] is True
    assert second["rows"] == first["rows"]
    assert fresh["cached"] is False
    assert fresh["rows"] != first["rows"]


async def test_questions_without_refresh_are_not_cached(client: AsyncClient, api: Api) -> None:
    workspace, environment, _ = await api.connected_workspace()
    question = await _question(client, workspace, query="select clock_timestamp()::text")
    qid = str(question["id"])

    first = (await _run(client, workspace, environment, qid)).json()
    second = (await _run(client, workspace, environment, qid)).json()

    assert second["cached"] is False
    assert second["rows"] != first["rows"]


async def test_adhoc_query_accepts_variables(client: AsyncClient, api: Api) -> None:
    workspace, environment, _ = await api.connected_workspace()

    response = await client.post(
        f"/api/v1/workspaces/{workspace}/environments/{environment}/queries",
        json={
            "sql": "select {{d}} as d [[, {{label}} as label]]",
            "parameters": [{"name": "d", "type": "date"}],
            "values": {"d": "2026-12-31"},
        },
    )

    assert response.status_code == 200, response.text
    assert response.json()["rows"] == [["2026-12-31"]]


async def test_dashboard_filters_and_refresh_override(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()
    dashboard, _ = await _dashboard(client, workspace)
    url = f"/api/v1/workspaces/{workspace}/dashboards/{dashboard}"

    response = await client.patch(
        url,
        json={
            "filters": [
                {"id": "channel", "label": "Channel"},
                {"id": "since", "label": "Since", "type": "date"},
            ],
            "refresh_seconds": 60,
        },
    )
    assert response.status_code == 200, response.text
    body = (await client.get(url)).json()
    assert [f["id"] for f in body["filters"]] == ["channel", "since"]
    assert body["refresh_seconds"] == 60

    duplicate = await client.patch(
        url, json={"filters": [{"id": "a", "label": "A"}, {"id": "a", "label": "B"}]}
    )
    assert duplicate.status_code == 422

    reset = await client.patch(url, json={"refresh_seconds": None})
    assert reset.json()["refresh_seconds"] is None
    assert len(reset.json()["filters"]) == 2


async def test_heading_link_and_mapped_cards(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()
    question = await _question(client, workspace, query="select {{ch}}")
    dashboard, page = await _dashboard(client, workspace)
    cards = f"/api/v1/workspaces/{workspace}/dashboards/{dashboard}/pages/{page}/cards"

    heading = await client.post(
        cards, json={"kind": "heading", "title": "Traffic", "layout": {"w": 12, "h": 1}}
    )
    link = await client.post(
        cards, json={"kind": "link", "title": "Runbook", "url": "https://example.com/runbook"}
    )
    mapped = await client.post(
        cards, json={"question_id": question["id"], "parameter_mappings": {"channel": "ch"}}
    )
    assert heading.status_code == 201, heading.text
    assert link.status_code == 201, link.text
    assert mapped.status_code == 201, mapped.text
    assert heading.json()["kind"] == "heading"
    assert link.json()["url"] == "https://example.com/runbook"
    assert mapped.json()["kind"] == "question"
    assert mapped.json()["parameter_mappings"] == {"channel": "ch"}

    unsafe = await client.post(cards, json={"kind": "link", "url": "javascript:alert(1)"})
    assert unsafe.status_code == 422
    wrong = await client.post(cards, json={"kind": "heading", "body": "no title"})
    assert wrong.status_code == 422


async def test_page_duplicates_with_its_cards(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()
    dashboard, page = await _dashboard(client, workspace)
    base = f"/api/v1/workspaces/{workspace}/dashboards/{dashboard}/pages"
    await client.post(f"{base}/{page}/cards", json={"body": "note", "layout": {"x": 6, "w": 6}})

    copy = await client.post(f"{base}/{page}/duplicate")

    assert copy.status_code == 201, copy.text
    assert copy.json()["name"] == "Overview (copy)"
    assert copy.json()["position"] == 1
    assert [(c["kind"], c["body"], c["layout"]["x"]) for c in copy.json()["cards"]] == [
        ("text", "note", 6)
    ]


async def test_table_column_groups_round_trip(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()
    question = await _question(
        client,
        workspace,
        visualisation={
            "type": "table",
            "column_groups": [["name", "email"], ["city", "region", "country"]],
        },
    )

    vis = question["visualisation"]
    assert isinstance(vis, dict)
    assert vis["type"] == "table"
    assert vis["column_groups"] == [["name", "email"], ["city", "region", "country"]]


async def test_table_composite_columns_round_trip(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()
    question = await _question(
        client,
        workspace,
        visualisation={
            "type": "table",
            "stack_labels": False,
            "composite_columns": [
                {
                    "label": "Name",
                    "rows": [
                        [
                            {"column": "first_name"},
                            {"text": " "},
                            {"column": "last_name"},
                        ],
                        [{"column": "city"}],
                    ],
                }
            ],
        },
    )

    vis = question["visualisation"]
    assert isinstance(vis, dict)
    assert vis["stack_labels"] is False
    composite = vis["composite_columns"]
    assert composite == [
        {
            "label": "Name",
            "rows": [
                [
                    {"column": "first_name", "text": None},
                    {"column": None, "text": " "},
                    {"column": "last_name", "text": None},
                ],
                [{"column": "city", "text": None}],
            ],
        }
    ]


async def test_composite_cell_needs_exactly_one_token(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()

    response = await client.post(
        f"/api/v1/workspaces/{workspace}/questions",
        json={
            "name": "q",
            "query": "select 1",
            "visualisation": {
                "type": "table",
                "composite_columns": [
                    {"rows": [[{"column": "a", "text": "oops"}]]},
                ],
            },
        },
    )

    assert response.status_code == 422


async def test_table_column_group_too_many_columns_is_rejected(
    client: AsyncClient, api: Api
) -> None:
    workspace = await api.workspace()

    response = await client.post(
        f"/api/v1/workspaces/{workspace}/questions",
        json={
            "name": "q",
            "query": "select 1",
            "visualisation": {"type": "table", "column_groups": [["a", "b", "c", "d", "e"]]},
        },
    )

    assert response.status_code == 422


async def test_export_and_import_a_question_in_another_workspace(
    client: AsyncClient, api: Api
) -> None:
    source_ws, _env, _src = await api.connected_workspace()
    question = await _question(
        client,
        source_ws,
        query="select 1 as n where 1 = {{flag}}",
        parameters=[{"name": "flag", "type": "number", "default": "1"}],
        refresh_seconds=30,
    )

    bundle = (
        await client.get(f"/api/v1/workspaces/{source_ws}/questions/{question['id']}/export")
    ).json()
    assert bundle["format"] == "sanjayawatch/v1"
    assert bundle["kind"] == "question"
    assert bundle["questions"][0]["query"] == "select 1 as n where 1 = {{flag}}"
    assert bundle["questions"][0]["parameters"][0]["name"] == "flag"
    # No connection detail anywhere in the bundle.
    assert "password" not in str(bundle) and "host" not in str(bundle)

    target_ws = await api.workspace("Target")
    result = await client.post(f"/api/v1/workspaces/{target_ws}/questions/import", json=bundle)
    assert result.status_code == 201, result.text
    imported = (await client.get(f"/api/v1/workspaces/{target_ws}/questions")).json()
    assert len(imported) == 1
    assert imported[0]["query"] == "select 1 as n where 1 = {{flag}}"
    assert imported[0]["parameters"][0]["name"] == "flag"


async def test_layout_export_omits_the_query(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()
    question = await _question(client, workspace, query="select secret_metric from vault")

    bundle = (
        await client.get(
            f"/api/v1/workspaces/{workspace}/questions/{question['id']}/export",
            params={"include_queries": "false"},
        )
    ).json()

    assert bundle["mode"] == "layout"
    assert bundle["questions"][0]["query"] is None
    assert "secret_metric" not in str(bundle)


async def test_export_and_import_a_dashboard_maps_sources(client: AsyncClient, api: Api) -> None:
    source_ws, _env, source = await api.connected_workspace()
    # Name the source so the bundle references it by name.
    question = await _question(client, source_ws, query="select 1 as n", source_id=source)
    dashboard, page = await _dashboard(client, source_ws)
    base = f"/api/v1/workspaces/{source_ws}/dashboards/{dashboard}"
    await client.post(
        f"{base}/pages/{page}/cards",
        json={"question_id": question["id"], "title": "One", "layout": {"x": 0, "w": 6, "h": 4}},
    )
    await client.post(f"{base}/pages/{page}/cards", json={"kind": "heading", "title": "Section"})

    bundle = (await client.get(f"{base}/export")).json()
    assert bundle["kind"] == "dashboard"
    assert bundle["dashboard"]["pages"][0]["cards"][0]["question_ref"] is not None
    assert {s["name"] for s in bundle["sources"]} == {"main-db"}

    target_ws = await api.workspace("Target")
    result = await client.post(f"/api/v1/workspaces/{target_ws}/dashboards/import", json=bundle)
    assert result.status_code == 201, result.text
    body = result.json()
    assert body["kind"] == "dashboard"
    assert "main-db" in body["created_sources"]  # source name brought across, no connection

    detail = (
        await client.get(f"/api/v1/workspaces/{target_ws}/dashboards/{body['dashboard_id']}")
    ).json()
    kinds = sorted(card["kind"] for card in detail["pages"][0]["cards"])
    assert kinds == ["heading", "question"]
    # The imported source exists but is not connected in the target environment.
    sources = (await client.get(f"/api/v1/workspaces/{target_ws}/sources")).json()
    assert any(s["name"] == "main-db" for s in sources)


async def test_import_rejects_an_unknown_format(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()

    response = await client.post(
        f"/api/v1/workspaces/{workspace}/questions/import",
        json={
            "format": "something/else",
            "kind": "question",
            "exported_at": "2026-01-01T00:00:00Z",
        },
    )

    assert response.status_code == 422


async def test_export_and_import_whole_workspace(client: AsyncClient, api: Api) -> None:
    source_ws = await api.workspace("Source")
    # two saved queries and a dashboard that uses one of them
    q1 = await _question(client, source_ws, name="Users", query="select 1 as n")
    await _question(client, source_ws, name="Orders", query="select 2 as n")
    dash_id, page_id = await _dashboard(client, source_ws)
    await client.post(
        f"/api/v1/workspaces/{source_ws}/dashboards/{dash_id}/pages/{page_id}/cards",
        json={
            "kind": "question",
            "question_id": q1["id"],
            "layout": {"x": 0, "y": 0, "w": 6, "h": 4},
        },
    )

    bundle = (await client.get(f"/api/v1/workspaces/{source_ws}/export")).json()
    assert bundle["kind"] == "workspace"
    assert len(bundle["questions"]) == 2
    assert len(bundle["dashboards"]) == 1

    target_ws = await api.workspace("Target")
    result = await client.post(f"/api/v1/workspaces/{target_ws}/import", json=bundle)
    assert result.status_code == 201, result.text
    body = result.json()
    assert body["kind"] == "workspace"
    assert len(body["question_ids"]) == 2
    assert len(body["dashboard_ids"]) == 1

    assert len((await client.get(f"/api/v1/workspaces/{target_ws}/questions")).json()) == 2
    assert len((await client.get(f"/api/v1/workspaces/{target_ws}/dashboards")).json()) == 1


async def test_table_row_detail_round_trip(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()
    question = await _question(
        client,
        workspace,
        visualisation={
            "type": "table",
            "row_detail": {
                "enabled": True,
                "title": "Staff details",
                "query": "select * from accounts_staffusers where id = {{id}}",
                "param_columns": {"id": "id"},
                "fields": [
                    {"column": "avatar_url", "label": "Photo", "type": "image"},
                    {"column": "bio", "type": "code"},
                ],
            },
        },
    )
    vis = question["visualisation"]
    assert isinstance(vis, dict)
    rd = vis["row_detail"]
    assert isinstance(rd, dict)
    assert rd["enabled"] is True
    assert rd["title"] == "Staff details"
    assert rd["param_columns"] == {"id": "id"}
    fields = rd["fields"]
    assert isinstance(fields, list)
    assert fields[0] == {"column": "avatar_url", "label": "Photo", "type": "image"}
    assert isinstance(fields[1], dict)
    assert fields[1]["type"] == "code"


async def test_dashboard_time_range_filter_round_trip(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()
    dash_id, _ = await _dashboard(client, workspace)
    response = await client.patch(
        f"/api/v1/workspaces/{workspace}/dashboards/{dash_id}",
        json={
            "filters": [
                {
                    "id": "range",
                    "label": "Time range",
                    "type": "time_range",
                    "since_var": "since",
                    "until_var": "until",
                },
                {
                    "id": "status",
                    "label": "Status",
                    "type": "select",
                    "options": ["active", "disabled"],
                },
            ]
        },
    )
    assert response.status_code == 200, response.text
    filters = response.json()["filters"]
    assert filters[0]["type"] == "time_range"
    assert filters[0]["since_var"] == "since"
    assert filters[1]["type"] == "select"
    assert filters[1]["options"] == ["active", "disabled"]
