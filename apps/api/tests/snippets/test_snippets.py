"""Snippet CRUD and end-to-end expansion in a real query."""

from httpx import AsyncClient

from tests.conftest import Api


def _snippets(workspace: str) -> str:
    return f"/api/v1/workspaces/{workspace}/snippets"


async def test_snippet_crud(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()

    created = await client.post(
        _snippets(workspace),
        json={
            "name": "recent",
            "description": "last day",
            "content": "at > now() - interval '1 day'",
        },
    )
    assert created.status_code == 201, created.text
    snippet_id = created.json()["id"]

    listed = await client.get(_snippets(workspace))
    assert [s["name"] for s in listed.json()] == ["recent"]

    patched = await client.patch(
        f"{_snippets(workspace)}/{snippet_id}", json={"content": "at > now() - interval '2 days'"}
    )
    assert patched.status_code == 200
    assert "2 days" in patched.json()["content"]

    deleted = await client.delete(f"{_snippets(workspace)}/{snippet_id}")
    assert deleted.status_code == 204
    assert (await client.get(_snippets(workspace))).json() == []


async def test_duplicate_name_conflicts(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()
    body = {"name": "cols", "content": "id, name"}
    assert (await client.post(_snippets(workspace), json=body)).status_code == 201
    assert (await client.post(_snippets(workspace), json=body)).status_code == 409


async def test_invalid_name_is_rejected(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()
    response = await client.post(
        _snippets(workspace), json={"name": "has spaces", "content": "1"}
    )
    assert response.status_code == 422


async def test_query_expands_snippet(client: AsyncClient, api: Api) -> None:
    workspace, environment, _ = await api.connected_workspace()
    await client.post(
        _snippets(workspace), json={"name": "two_cols", "content": "1 as a, 2 as b"}
    )

    response = await client.post(
        f"/api/v1/workspaces/{workspace}/environments/{environment}/queries",
        json={"sql": "select {{snippet: two_cols}}"},
    )

    assert response.status_code == 200, response.text
    body = response.json()
    assert [c["name"] for c in body["columns"]] == ["a", "b"]
    assert body["rows"] == [[1, 2]]


async def test_query_with_unknown_snippet_is_rejected(client: AsyncClient, api: Api) -> None:
    workspace, environment, _ = await api.connected_workspace()
    response = await client.post(
        f"/api/v1/workspaces/{workspace}/environments/{environment}/queries",
        json={"sql": "select {{snippet: nope}}"},
    )
    assert response.status_code == 422
    assert response.json()["code"] == "queries.snippet_unknown"
