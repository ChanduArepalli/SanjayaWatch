from uuid import uuid7

from httpx import AsyncClient

from tests.conftest import Api


async def test_workspace_gets_a_slug_from_its_name(client: AsyncClient) -> None:
    response = await client.post("/api/v1/workspaces", json={"name": "Shop Backend"})

    assert response.status_code == 201
    assert response.json()["slug"] == "shop-backend"


async def test_duplicate_workspace_slug_is_a_conflict(client: AsyncClient, api: Api) -> None:
    await api.workspace("Shop")

    response = await client.post("/api/v1/workspaces", json={"name": "shop"})

    assert response.status_code == 409
    assert response.json()["code"] == "request.conflict"


async def test_unknown_workspace_is_not_found(client: AsyncClient) -> None:
    response = await client.get(f"/api/v1/workspaces/{uuid7()}")

    assert response.status_code == 404
    assert response.json()["code"] == "workspaces.not_found"


async def test_first_environment_becomes_default_and_default_can_move(
    client: AsyncClient, api: Api
) -> None:
    workspace = await api.workspace()
    prod = await api.environment(workspace, "Prod")
    staging = await api.environment(workspace, "Staging")
    base = f"/api/v1/workspaces/{workspace}/environments"

    before = {e["id"]: e for e in (await client.get(base)).json()}
    assert before[prod]["is_default"] is True
    assert before[staging]["is_default"] is False
    assert [before[prod]["position"], before[staging]["position"]] == [0, 1]

    response = await client.patch(f"{base}/{staging}", json={"is_default": True})
    assert response.status_code == 200

    after = {e["id"]: e for e in (await client.get(base)).json()}
    assert after[prod]["is_default"] is False
    assert after[staging]["is_default"] is True


async def test_environment_can_be_protected_and_coloured(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()

    response = await client.post(
        f"/api/v1/workspaces/{workspace}/environments",
        json={"name": "Prod", "is_protected": True, "color": "oklch(0.58 0.22 27)"},
    )

    assert response.status_code == 201
    assert response.json()["is_protected"] is True
    assert response.json()["color"] == "oklch(0.58 0.22 27)"


async def test_environment_colour_must_be_oklch(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()

    response = await client.post(
        f"/api/v1/workspaces/{workspace}/environments", json={"name": "Prod", "color": "#ff0000"}
    )

    assert response.status_code == 422
    assert response.json()["code"] == "request.validation_failed"


async def test_environment_of_another_workspace_is_not_found(client: AsyncClient, api: Api) -> None:
    shop = await api.workspace("Shop")
    blog = await api.workspace("Blog")
    shop_prod = await api.environment(shop, "Prod")

    response = await client.patch(
        f"/api/v1/workspaces/{blog}/environments/{shop_prod}", json={"name": "Hijacked"}
    )

    assert response.status_code == 404


async def test_deleting_a_workspace_removes_its_environments(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()
    await api.environment(workspace, "Prod")

    assert (await client.delete(f"/api/v1/workspaces/{workspace}")).status_code == 204
    assert (await client.get(f"/api/v1/workspaces/{workspace}/environments")).status_code == 404


async def test_workspace_theme_colour_can_be_set_and_reset(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()
    url = f"/api/v1/workspaces/{workspace}"

    set_colour = await client.patch(url, json={"theme_color": "oklch(0.66 0.19 45)"})
    assert set_colour.status_code == 200
    assert set_colour.json()["theme_color"] == "oklch(0.66 0.19 45)"
    assert (await client.patch(url, json={"name": "Renamed"})).json()[
        "theme_color"
    ] == "oklch(0.66 0.19 45)"

    assert (await client.patch(url, json={"theme_color": "#ff6600"})).status_code == 422
    assert (await client.patch(url, json={"theme_color": None})).json()["theme_color"] is None


async def test_display_settings_cascade_and_validate(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()
    env = await api.environment(workspace, "Prod")
    ws_url = f"/api/v1/workspaces/{workspace}"
    env_url = f"/api/v1/workspaces/{workspace}/environments/{env}"

    set_ws = await client.patch(
        ws_url,
        json={
            "display_settings": {
                "timezone": "Asia/Kolkata",
                "date_style": "iso",
                "time_style": "24h",
                "number_locale": "en-IN",
                "row_limit": 500,
            }
        },
    )
    assert set_ws.status_code == 200, set_ws.text
    assert set_ws.json()["display_settings"]["timezone"] == "Asia/Kolkata"
    assert set_ws.json()["display_settings"]["row_limit"] == 500

    # Environment overrides only the timezone; other fields stay empty (inherit on the client).
    set_env = await client.patch(env_url, json={"display_settings": {"timezone": "Europe/Berlin"}})
    assert set_env.status_code == 200
    assert set_env.json()["display_settings"]["timezone"] == "Europe/Berlin"
    assert set_env.json()["display_settings"]["date_style"] is None

    # Renaming the workspace keeps its display settings.
    assert (await client.patch(ws_url, json={"name": "Renamed"})).json()["display_settings"][
        "date_style"
    ] == "iso"


async def test_display_settings_reject_bad_values(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()
    url = f"/api/v1/workspaces/{workspace}"

    assert (
        await client.patch(url, json={"display_settings": {"timezone": "Mars/Base"}})
    ).status_code == 422
    assert (
        await client.patch(url, json={"display_settings": {"date_style": "klingon"}})
    ).status_code == 422
    assert (await client.patch(url, json={"display_settings": {"row_limit": 0}})).status_code == 422
    assert (
        await client.patch(url, json={"display_settings": {"row_limit": 999999}})
    ).status_code == 422
