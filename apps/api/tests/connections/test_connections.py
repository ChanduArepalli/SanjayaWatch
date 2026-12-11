from httpx import AsyncClient
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from sanjayawatch.models import AuditEvent, Connection
from tests.conftest import Api


async def test_password_is_encrypted_and_never_returned(
    client: AsyncClient, api: Api, session: AsyncSession
) -> None:
    workspace = await api.workspace()
    environment = await api.environment(workspace, "Prod")
    source = await api.source(workspace)

    body = await api.connect(workspace, environment, source, password="hunter2-plain")

    assert body["has_password"] is True
    assert "password" not in body
    stored = (await session.exec(select(Connection))).one()
    assert stored.password_ciphertext is not None
    assert b"hunter2-plain" not in stored.password_ciphertext
    listing = await client.get(
        f"/api/v1/workspaces/{workspace}/environments/{environment}/connections"
    )
    assert "hunter2-plain" not in listing.text


async def test_first_database_is_primary_and_primary_can_move(
    client: AsyncClient, api: Api
) -> None:
    workspace, environment, main = await api.connected_workspace()
    analytics = await api.source(workspace, "analytics-db")
    second = await api.connect(workspace, environment, analytics)
    base = f"/api/v1/workspaces/{workspace}/environments/{environment}/connections"
    assert second["is_primary"] is False

    response = await client.post(f"{base}/{analytics}/primary")

    assert response.status_code == 200
    assert response.json()["is_primary"] is True
    by_source = {row["source"]["id"]: row["connection"] for row in (await client.get(base)).json()}
    assert by_source[main]["is_primary"] is False
    assert by_source[analytics]["is_primary"] is True


async def test_each_environment_has_its_own_connection_for_a_source(
    client: AsyncClient, api: Api
) -> None:
    workspace, _prod, source = await api.connected_workspace()
    staging = await api.environment(workspace, "Staging")

    listing = await client.get(f"/api/v1/workspaces/{workspace}/environments/{staging}/connections")

    assert listing.status_code == 200
    assert listing.json() == [
        {
            "source": {"id": source, "name": "main-db", "kind": "database", "engine": "postgresql"},
            "connection": None,
        }
    ]


async def test_updating_without_password_keeps_the_stored_one(
    client: AsyncClient, api: Api
) -> None:
    workspace, environment, source = await api.connected_workspace()
    url = f"/api/v1/workspaces/{workspace}/environments/{environment}/connections/{source}"
    body = api.connection_body()
    del body["password"]

    assert (await client.put(url, json=body)).json()["has_password"] is True
    assert (await client.post(f"{url}/test")).json()["ok"] is True


async def test_connection_test_reports_success_and_failure(client: AsyncClient, api: Api) -> None:
    workspace, environment, source = await api.connected_workspace()
    url = f"/api/v1/workspaces/{workspace}/environments/{environment}/connections/{source}"

    good = (await client.post(f"{url}/test")).json()
    assert good["ok"] is True
    assert good["server_version"]

    await api.connect(workspace, environment, source, password="definitely-wrong")
    bad = (await client.post(f"{url}/test")).json()
    assert bad["ok"] is False
    assert bad["error"]
    assert "definitely-wrong" not in bad["error"]
    listing = await client.get(
        f"/api/v1/workspaces/{workspace}/environments/{environment}/connections"
    )
    assert listing.json()[0]["connection"]["status"] == "failing"


async def test_link_local_hosts_are_refused(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()
    environment = await api.environment(workspace, "Prod")
    source = await api.source(workspace)
    url = f"/api/v1/workspaces/{workspace}/environments/{environment}/connections/{source}"
    await client.put(url, json={**api.connection_body(), "host": "169.254.169.254"})

    result = (await client.post(f"{url}/test")).json()

    assert result["ok"] is False


async def test_source_names_are_unique_and_lowercase(client: AsyncClient, api: Api) -> None:
    workspace = await api.workspace()
    await api.source(workspace, "main-db")
    url = f"/api/v1/workspaces/{workspace}/sources"

    assert (await client.post(url, json={"name": "main-db"})).status_code == 409
    assert (await client.post(url, json={"name": "Main DB"})).status_code == 422


async def test_connection_changes_are_audited_without_secrets(
    api: Api, session: AsyncSession
) -> None:
    workspace = await api.workspace()
    environment = await api.environment(workspace, "Prod")
    source = await api.source(workspace)
    await api.connect(workspace, environment, source, password="hunter2-plain")

    events = (await session.exec(select(AuditEvent))).all()

    actions = [event.action for event in events]
    assert "connection.created" in actions
    assert all(event.actor == "local-operator" for event in events)
    assert all("hunter2-plain" not in str(event.detail) for event in events)
