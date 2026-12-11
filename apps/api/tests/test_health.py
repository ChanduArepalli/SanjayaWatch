from httpx import AsyncClient


async def test_healthz_reports_ok_with_request_id(client: AsyncClient) -> None:
    response = await client.get("/healthz")

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["time"].endswith(("Z", "+00:00"))
    assert response.headers["X-Request-ID"]


async def test_readyz_checks_the_database(client: AsyncClient) -> None:
    response = await client.get("/readyz")

    assert response.status_code == 200
    assert response.json()["status"] == "ok"


async def test_incoming_request_id_is_echoed(client: AsyncClient) -> None:
    response = await client.get("/healthz", headers={"X-Request-ID": "trace-12345678"})

    assert response.headers["X-Request-ID"] == "trace-12345678"


async def test_unknown_route_returns_problem_details(client: AsyncClient) -> None:
    response = await client.get("/api/v1/does-not-exist")

    assert response.status_code == 404
    assert response.headers["content-type"].startswith("application/problem+json")
    body = response.json()
    assert body["code"] == "http.not_found"
    assert body["instance"] == "/api/v1/does-not-exist"
    assert body["request_id"] == response.headers["X-Request-ID"]
