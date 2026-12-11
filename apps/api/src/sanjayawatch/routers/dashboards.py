"""Saved questions, dashboards, pages and cards."""

from http import HTTPStatus
from uuid import UUID

from fastapi import APIRouter, Depends

from sanjayawatch.core.actor import bind_actor
from sanjayawatch.core.db import SessionDep
from sanjayawatch.routers.deps import EnvironmentDep, WorkspaceDep, problems
from sanjayawatch.schemas.dashboards import (
    CardCreate,
    CardMove,
    CardRead,
    CardUpdate,
    DashboardCreate,
    DashboardDetailRead,
    DashboardRead,
    DashboardUpdate,
    PageCreate,
    PageLayoutUpdate,
    PageRead,
    PageUpdate,
    QuestionCreate,
    QuestionRead,
    QuestionRunRead,
    QuestionRunRequest,
    QuestionUpdate,
)
from sanjayawatch.schemas.transfer import Bundle, ImportResult
from sanjayawatch.services import dashboards as service
from sanjayawatch.services import transfer

router = APIRouter(
    prefix="/api/v1/workspaces/{workspace_id}",
    tags=["dashboards"],
    dependencies=[Depends(bind_actor)],
)
QUESTION = "/questions/{question_id}"
DASHBOARD = "/dashboards/{dashboard_id}"
PAGE = DASHBOARD + "/pages/{page_id}"
CARD = PAGE + "/cards/{card_id}"


@router.get(
    "/questions",
    response_model=list[QuestionRead],
    summary="List saved questions",
    responses=problems(404),
)
async def list_questions(workspace: WorkspaceDep, session: SessionDep) -> list[QuestionRead]:
    return await service.list_questions(session, workspace)


@router.post(
    "/questions",
    response_model=QuestionRead,
    status_code=HTTPStatus.CREATED,
    summary="Save a SQL query as a question",
    responses=problems(404),
)
async def create_question(
    data: QuestionCreate, workspace: WorkspaceDep, session: SessionDep
) -> QuestionRead:
    return await service.create_question(session, workspace, data)


@router.get(
    QUESTION, response_model=QuestionRead, summary="Read a question", responses=problems(404)
)
async def read_question(
    question_id: UUID, workspace: WorkspaceDep, session: SessionDep
) -> QuestionRead:
    question = await service.get_question(session, workspace, question_id)
    return await service.read_question(session, question)


@router.patch(
    QUESTION,
    response_model=QuestionRead,
    summary="Change a question's query, chart or refresh interval",
    responses=problems(404),
)
async def update_question(
    question_id: UUID, data: QuestionUpdate, workspace: WorkspaceDep, session: SessionDep
) -> QuestionRead:
    question = await service.get_question(session, workspace, question_id)
    return await service.update_question(session, workspace, question, data)


@router.delete(
    QUESTION,
    status_code=HTTPStatus.NO_CONTENT,
    summary="Delete a question (refused while a card uses it)",
    responses=problems(404, 409),
)
async def delete_question(question_id: UUID, workspace: WorkspaceDep, session: SessionDep) -> None:
    question = await service.get_question(session, workspace, question_id)
    await service.delete_question(session, question)


@router.post(
    "/environments/{environment_id}" + QUESTION + "/run",
    response_model=QuestionRunRead,
    summary="Run a question with filter values; results are shared for the refresh interval",
    responses=problems(400, 404, 502, 504),
)
async def run_question(
    question_id: UUID,
    workspace: WorkspaceDep,
    environment: EnvironmentDep,
    session: SessionDep,
    data: QuestionRunRequest | None = None,
) -> QuestionRunRead:
    question = await service.get_question(session, workspace, question_id)
    return await service.run_question(
        session, workspace, environment, question, data or QuestionRunRequest()
    )


@router.get(
    QUESTION + "/export",
    response_model=Bundle,
    summary="Export a saved query as a shareable bundle (no connection details)",
    responses=problems(404),
)
async def export_question(
    question_id: UUID,
    workspace: WorkspaceDep,
    session: SessionDep,
    include_queries: bool = True,
) -> Bundle:
    question = await service.get_question(session, workspace, question_id)
    return await transfer.export_question(
        session, workspace, question, include_query=include_queries
    )


@router.post(
    "/questions/import",
    response_model=ImportResult,
    status_code=HTTPStatus.CREATED,
    summary="Import saved queries from a bundle",
    responses=problems(404, 422),
)
async def import_questions(
    bundle: Bundle, workspace: WorkspaceDep, session: SessionDep
) -> ImportResult:
    return await transfer.import_bundle(session, workspace, bundle)


@router.get(
    "/export",
    response_model=Bundle,
    summary="Export the whole workspace: every saved query and dashboard (no connections)",
    responses=problems(404),
)
async def export_workspace(
    workspace: WorkspaceDep,
    session: SessionDep,
    include_queries: bool = True,
) -> Bundle:
    return await transfer.export_workspace(session, workspace, include_query=include_queries)


@router.post(
    "/import",
    response_model=ImportResult,
    status_code=HTTPStatus.CREATED,
    summary="Import a bundle of any kind — a query, a dashboard, or a whole workspace",
    responses=problems(404, 422),
)
async def import_bundle(
    bundle: Bundle, workspace: WorkspaceDep, session: SessionDep
) -> ImportResult:
    return await transfer.import_bundle(session, workspace, bundle)


@router.get(
    DASHBOARD + "/export",
    response_model=Bundle,
    summary="Export a dashboard with its queries (never connections or environments)",
    responses=problems(404),
)
async def export_dashboard(
    dashboard_id: UUID,
    workspace: WorkspaceDep,
    session: SessionDep,
    include_queries: bool = True,
) -> Bundle:
    dashboard = await service.get_dashboard(session, workspace, dashboard_id)
    return await transfer.export_dashboard(
        session, workspace, dashboard, include_query=include_queries
    )


@router.post(
    "/dashboards/import",
    response_model=ImportResult,
    status_code=HTTPStatus.CREATED,
    summary="Import a dashboard from a bundle (maps source names; connect them afterwards)",
    responses=problems(404, 422),
)
async def import_dashboard(
    bundle: Bundle, workspace: WorkspaceDep, session: SessionDep
) -> ImportResult:
    return await transfer.import_bundle(session, workspace, bundle)


@router.get(
    "/dashboards",
    response_model=list[DashboardRead],
    summary="List dashboards",
    responses=problems(404),
)
async def list_dashboards(workspace: WorkspaceDep, session: SessionDep) -> list[DashboardRead]:
    return await service.list_dashboards(session, workspace)


@router.post(
    "/dashboards",
    response_model=DashboardDetailRead,
    status_code=HTTPStatus.CREATED,
    summary="Create a dashboard with one empty page",
    responses=problems(404),
)
async def create_dashboard(
    data: DashboardCreate, workspace: WorkspaceDep, session: SessionDep
) -> DashboardDetailRead:
    return await service.create_dashboard(session, workspace, data)


@router.get(
    DASHBOARD,
    response_model=DashboardDetailRead,
    summary="Read a dashboard with its pages and cards",
    responses=problems(404),
)
async def read_dashboard(
    dashboard_id: UUID, workspace: WorkspaceDep, session: SessionDep
) -> DashboardDetailRead:
    dashboard = await service.get_dashboard(session, workspace, dashboard_id)
    return await service.read_dashboard(session, dashboard)


@router.patch(
    DASHBOARD,
    response_model=DashboardRead,
    summary="Rename or describe a dashboard",
    responses=problems(404),
)
async def update_dashboard(
    dashboard_id: UUID, data: DashboardUpdate, workspace: WorkspaceDep, session: SessionDep
) -> DashboardRead:
    dashboard = await service.get_dashboard(session, workspace, dashboard_id)
    return await service.update_dashboard(session, dashboard, data)


@router.delete(
    DASHBOARD,
    status_code=HTTPStatus.NO_CONTENT,
    summary="Delete a dashboard",
    responses=problems(404),
)
async def delete_dashboard(
    dashboard_id: UUID, workspace: WorkspaceDep, session: SessionDep
) -> None:
    dashboard = await service.get_dashboard(session, workspace, dashboard_id)
    await service.delete_dashboard(session, dashboard)


@router.post(
    DASHBOARD + "/pages",
    response_model=PageRead,
    status_code=HTTPStatus.CREATED,
    summary="Add a page",
    responses=problems(404),
)
async def create_page(
    dashboard_id: UUID, data: PageCreate, workspace: WorkspaceDep, session: SessionDep
) -> PageRead:
    dashboard = await service.get_dashboard(session, workspace, dashboard_id)
    return await service.create_page(session, dashboard, data)


@router.patch(
    PAGE, response_model=PageRead, summary="Rename or move a page", responses=problems(404)
)
async def update_page(
    dashboard_id: UUID,
    page_id: UUID,
    data: PageUpdate,
    workspace: WorkspaceDep,
    session: SessionDep,
) -> PageRead:
    dashboard = await service.get_dashboard(session, workspace, dashboard_id)
    page = await service.get_page(session, dashboard, page_id)
    return await service.update_page(session, page, data)


@router.delete(
    PAGE,
    status_code=HTTPStatus.NO_CONTENT,
    summary="Delete a page and its cards",
    responses=problems(404, 409),
)
async def delete_page(
    dashboard_id: UUID, page_id: UUID, workspace: WorkspaceDep, session: SessionDep
) -> None:
    dashboard = await service.get_dashboard(session, workspace, dashboard_id)
    page = await service.get_page(session, dashboard, page_id)
    await service.delete_page(session, dashboard, page)


@router.post(
    PAGE + "/duplicate",
    response_model=PageRead,
    status_code=HTTPStatus.CREATED,
    summary="Copy a page and its cards",
    responses=problems(404),
)
async def duplicate_page(
    dashboard_id: UUID, page_id: UUID, workspace: WorkspaceDep, session: SessionDep
) -> PageRead:
    dashboard = await service.get_dashboard(session, workspace, dashboard_id)
    page = await service.get_page(session, dashboard, page_id)
    return await service.duplicate_page(session, dashboard, page)


@router.put(
    PAGE + "/layout",
    response_model=PageRead,
    summary="Save card positions after drag or resize",
    responses=problems(404),
)
async def save_layout(
    dashboard_id: UUID,
    page_id: UUID,
    data: PageLayoutUpdate,
    workspace: WorkspaceDep,
    session: SessionDep,
) -> PageRead:
    dashboard = await service.get_dashboard(session, workspace, dashboard_id)
    page = await service.get_page(session, dashboard, page_id)
    return await service.save_layout(session, page, data)


@router.post(
    PAGE + "/cards",
    response_model=CardRead,
    status_code=HTTPStatus.CREATED,
    summary="Add a question card or a text card",
    responses=problems(404),
)
async def create_card(
    dashboard_id: UUID,
    page_id: UUID,
    data: CardCreate,
    workspace: WorkspaceDep,
    session: SessionDep,
) -> CardRead:
    dashboard = await service.get_dashboard(session, workspace, dashboard_id)
    page = await service.get_page(session, dashboard, page_id)
    return await service.create_card(session, workspace, page, data)


@router.patch(
    CARD,
    response_model=CardRead,
    summary="Change a card's title, size, position or chart",
    responses=problems(404),
)
async def update_card(
    dashboard_id: UUID,
    page_id: UUID,
    card_id: UUID,
    data: CardUpdate,
    workspace: WorkspaceDep,
    session: SessionDep,
) -> CardRead:
    dashboard = await service.get_dashboard(session, workspace, dashboard_id)
    page = await service.get_page(session, dashboard, page_id)
    card = await service.get_card(session, page, card_id)
    return await service.update_card(session, card, data)


@router.post(
    CARD + "/move",
    response_model=CardRead,
    summary="Move a card to another page",
    responses=problems(404),
)
async def move_card(
    dashboard_id: UUID,
    page_id: UUID,
    card_id: UUID,
    data: CardMove,
    workspace: WorkspaceDep,
    session: SessionDep,
) -> CardRead:
    dashboard = await service.get_dashboard(session, workspace, dashboard_id)
    page = await service.get_page(session, dashboard, page_id)
    card = await service.get_card(session, page, card_id)
    target = await service.get_page(session, dashboard, data.page_id)
    return await service.move_card(session, card, target)


@router.delete(
    CARD, status_code=HTTPStatus.NO_CONTENT, summary="Remove a card", responses=problems(404)
)
async def delete_card(
    dashboard_id: UUID, page_id: UUID, card_id: UUID, workspace: WorkspaceDep, session: SessionDep
) -> None:
    dashboard = await service.get_dashboard(session, workspace, dashboard_id)
    page = await service.get_page(session, dashboard, page_id)
    card = await service.get_card(session, page, card_id)
    await service.delete_card(session, card)
