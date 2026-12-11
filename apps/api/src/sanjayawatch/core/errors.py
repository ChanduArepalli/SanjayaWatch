"""RFC 9457 Problem Details for every error, through one set of handlers."""

from http import HTTPStatus

import structlog
from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.requests import Request
from starlette.responses import JSONResponse

from sanjayawatch.core.request_id import get_request_id

PROBLEM_MEDIA_TYPE = "application/problem+json"
log = structlog.get_logger(__name__)


class FieldProblem(BaseModel):
    field: str
    message: str


class ProblemDetail(BaseModel):
    type: str = "about:blank"
    title: str
    status: int
    code: str
    detail: str | None = None
    instance: str | None = None
    request_id: str | None = None
    errors: list[FieldProblem] | None = None


class AppError(Exception):
    """Raise from services and routers; rendered as a Problem Details response."""

    def __init__(self, *, status: int, code: str, title: str, detail: str | None = None) -> None:
        super().__init__(title)
        self.status = status
        self.code = code
        self.title = title
        self.detail = detail


def _respond(request: Request, problem: ProblemDetail) -> JSONResponse:
    problem.instance = request.url.path
    problem.request_id = get_request_id(request)
    return JSONResponse(
        status_code=problem.status,
        content=problem.model_dump(exclude_none=True),
        media_type=PROBLEM_MEDIA_TYPE,
    )


async def _app_error(request: Request, exc: Exception) -> JSONResponse:
    if not isinstance(exc, AppError):
        raise exc
    return _respond(
        request,
        ProblemDetail(title=exc.title, status=exc.status, code=exc.code, detail=exc.detail),
    )


async def _http_error(request: Request, exc: Exception) -> JSONResponse:
    if not isinstance(exc, StarletteHTTPException):
        raise exc
    phrase = HTTPStatus(exc.status_code).phrase
    return _respond(
        request,
        ProblemDetail(
            title=phrase,
            status=exc.status_code,
            code=f"http.{phrase.lower().replace(' ', '_')}",
        ),
    )


async def _validation_error(request: Request, exc: Exception) -> JSONResponse:
    if not isinstance(exc, RequestValidationError):
        raise exc
    errors = [
        FieldProblem(field=".".join(str(part) for part in error["loc"]), message=str(error["msg"]))
        for error in exc.errors()
    ]
    return _respond(
        request,
        ProblemDetail(
            title="Request validation failed",
            status=HTTPStatus.UNPROCESSABLE_ENTITY,
            code="request.validation_failed",
            errors=errors,
        ),
    )


async def _unhandled_error(request: Request, exc: Exception) -> JSONResponse:
    log.error("unhandled_error", path=request.url.path, exc_info=exc)
    return _respond(
        request,
        ProblemDetail(
            title="Internal server error",
            status=HTTPStatus.INTERNAL_SERVER_ERROR,
            code="server.internal_error",
        ),
    )


def register_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(AppError, _app_error)
    app.add_exception_handler(StarletteHTTPException, _http_error)
    app.add_exception_handler(RequestValidationError, _validation_error)
    app.add_exception_handler(Exception, _unhandled_error)
