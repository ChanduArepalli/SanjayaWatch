"""Application factory."""

from importlib.metadata import version

from fastapi import FastAPI

from sanjayawatch.core.errors import register_error_handlers
from sanjayawatch.core.logging import configure_logging
from sanjayawatch.core.request_id import request_id_middleware
from sanjayawatch.core.settings import get_settings
from sanjayawatch.routers import (
    connections,
    dashboards,
    health,
    log_streams,
    snippets,
    workspaces,
)


def create_app() -> FastAPI:
    settings = get_settings()
    configure_logging(json_logs=settings.environment != "dev", level=settings.log_level)
    app = FastAPI(
        title="SanjayaWatch API",
        version=version("sanjayawatch"),
        docs_url="/api/docs",
        redoc_url=None,
        openapi_url="/api/openapi.json",
    )
    app.middleware("http")(request_id_middleware)
    register_error_handlers(app)
    app.include_router(health.router)
    app.include_router(workspaces.router)
    app.include_router(connections.router)
    app.include_router(dashboards.router)
    app.include_router(snippets.router)
    app.include_router(log_streams.router)
    return app


app = create_app()
