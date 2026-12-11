"""Saved questions, and dashboards made of pages and cards."""

from http import HTTPStatus
from uuid import UUID

from pydantic import TypeAdapter
from sqlmodel.ext.asyncio.session import AsyncSession

from sanjayawatch.core.errors import AppError
from sanjayawatch.core.settings import get_settings
from sanjayawatch.models import (
    Card,
    Dashboard,
    DashboardPage,
    Environment,
    Question,
    Source,
    Workspace,
)
from sanjayawatch.repositories import connections as connections_repo
from sanjayawatch.repositories import dashboards as repo
from sanjayawatch.repositories.common import commit, flush, get_by_public_id, not_found
from sanjayawatch.schemas.connections import QueryResultRead
from sanjayawatch.schemas.dashboards import (
    CardCreate,
    CardKind,
    CardLayout,
    CardRead,
    CardUpdate,
    DashboardCreate,
    DashboardDetailRead,
    DashboardFilter,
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
    Visualisation,
)
from sanjayawatch.schemas.variables import VariableSpec
from sanjayawatch.services import connections as connections_service
from sanjayawatch.services import result_cache, sql_template
from sanjayawatch.services import snippets as snippets_service

_KINDS = TypeAdapter[CardKind](CardKind)

# ── questions ────────────────────────────────────────────────────────────────


def _question_read(question: Question, source_public_id: UUID | None) -> QuestionRead:
    return QuestionRead(
        id=question.public_id,
        name=question.name,
        description=question.description,
        query=question.query,
        source_id=source_public_id,
        visualisation=Visualisation.model_validate(question.visualisation),
        refresh_seconds=question.refresh_seconds,
        parameters=[VariableSpec.model_validate(p) for p in question.parameters],
        updated_at=question.updated_at,
    )


def _check_refresh(refresh_seconds: int | None) -> None:
    minimum = get_settings().min_refresh_seconds
    if refresh_seconds is not None and refresh_seconds < minimum:
        raise AppError(
            status=HTTPStatus.UNPROCESSABLE_ENTITY,
            code="dashboards.refresh_too_frequent",
            title="Refresh interval is too short",
            detail=f"The shortest refresh interval is {minimum} seconds.",
        )


async def _source_of(session: AsyncSession, question: Question) -> Source | None:
    if question.source_id is None:
        return None
    return await connections_repo.get_source(session, question.source_id)


async def list_questions(session: AsyncSession, workspace: Workspace) -> list[QuestionRead]:
    rows = await repo.list_questions(session, workspace.pk)
    return [_question_read(question, source_public_id) for question, source_public_id in rows]


async def get_question(session: AsyncSession, workspace: Workspace, question_id: UUID) -> Question:
    question = await get_by_public_id(session, Question, question_id)
    if question is None or question.workspace_id != workspace.pk:
        raise not_found("dashboards", "Question")
    return question


async def read_question(session: AsyncSession, question: Question) -> QuestionRead:
    source = await _source_of(session, question)
    return _question_read(question, None if source is None else source.public_id)


async def create_question(
    session: AsyncSession, workspace: Workspace, data: QuestionCreate
) -> QuestionRead:
    _check_refresh(data.refresh_seconds)
    source: Source | None = None
    if data.source_id is not None:
        source = await connections_service.get_source(session, workspace, data.source_id)
    question = Question(
        workspace_id=workspace.pk,
        source_id=None if source is None else source.pk,
        name=data.name,
        description=data.description,
        query=data.query,
        visualisation=data.visualisation.to_json(),
        refresh_seconds=data.refresh_seconds,
        parameters=[p.to_json() for p in data.parameters],
    )
    session.add(question)
    await commit(session)
    return _question_read(question, data.source_id)


async def update_question(
    session: AsyncSession, workspace: Workspace, question: Question, data: QuestionUpdate
) -> QuestionRead:
    """Fields left out stay as they are; `source_id` and `refresh_seconds` may be set to null."""
    sent = data.model_fields_set
    if data.name is not None:
        question.name = data.name
    if "description" in sent:
        question.description = data.description
    if data.query is not None:
        question.query = data.query
    if data.visualisation is not None:
        question.visualisation = data.visualisation.to_json()
    if data.parameters is not None:
        question.parameters = [p.to_json() for p in data.parameters]
    if "refresh_seconds" in sent:
        _check_refresh(data.refresh_seconds)
        question.refresh_seconds = data.refresh_seconds
    if "source_id" in sent:
        if data.source_id is None:
            question.source_id = None
        else:
            source = await connections_service.get_source(session, workspace, data.source_id)
            question.source_id = source.pk
    session.add(question)
    await commit(session)
    return await read_question(session, question)


async def delete_question(session: AsyncSession, question: Question) -> None:
    await session.delete(question)
    await commit(session)


async def run_question(
    session: AsyncSession,
    workspace: Workspace,
    environment: Environment,
    question: Question,
    request: QuestionRunRequest,
) -> QuestionRunRead:
    """Run a saved question against whatever its source resolves to in this environment.

    Results are shared through the result cache for the viewer's refresh interval, so many viewers
    of one live dashboard cost the database one query per interval.
    """
    source = await _source_of(session, question)
    if source is None:
        source, connection = await connections_service.resolve_primary(session, environment)
    else:
        connection = await connections_service.get_connection(session, environment, source)
    declared = [VariableSpec.model_validate(p) for p in question.parameters]
    expanded = await snippets_service.expand(session, workspace.pk, question.query)
    rendered = sql_template.render(
        expanded, [v.to_variable() for v in declared], request.values
    )
    ttl_seconds = request.refresh_seconds or question.refresh_seconds

    async def produce() -> str:
        result = await connections_service.execute(
            session,
            workspace=workspace,
            environment=environment,
            source=source,
            connection=connection,
            sql=rendered.sql,
            args=rendered.args,
            origin="question",
        )
        return result.model_dump_json()

    if ttl_seconds is None:
        payload, hit = await produce(), False
    else:
        key = result_cache.cache_key(
            connection.public_id, connection.updated_at, rendered.sql, rendered.args
        )
        payload, hit = await result_cache.cached(
            key, max(1000, ttl_seconds * 1000 - 500), produce, fresh=request.fresh
        )
    result = QueryResultRead.model_validate_json(payload)
    return QuestionRunRead(
        **result.model_dump(exclude={"cached"}),
        cached=hit,
        question_id=question.public_id,
        visualisation=Visualisation.model_validate(question.visualisation),
        refresh_seconds=question.refresh_seconds,
    )


# ── dashboards ───────────────────────────────────────────────────────────────


def _dashboard_read(dashboard: Dashboard) -> DashboardRead:
    return DashboardRead(
        id=dashboard.public_id,
        name=dashboard.name,
        description=dashboard.description,
        filters=[DashboardFilter.model_validate(f) for f in dashboard.filters],
        refresh_seconds=dashboard.refresh_seconds,
        updated_at=dashboard.updated_at,
    )


def _card_read(card: Card, question_public_id: UUID | None) -> CardRead:
    return CardRead(
        id=card.public_id,
        kind=_KINDS.validate_python(card.kind),
        question_id=question_public_id,
        title=card.title,
        body=card.body,
        url=card.url,
        parameter_mappings=card.parameter_mappings,
        layout=CardLayout.model_validate(card.layout),
        visualisation=(
            None if card.visualisation is None else Visualisation.model_validate(card.visualisation)
        ),
    )


async def list_dashboards(session: AsyncSession, workspace: Workspace) -> list[DashboardRead]:
    return [_dashboard_read(d) for d in await repo.list_dashboards(session, workspace.pk)]


async def get_dashboard(
    session: AsyncSession, workspace: Workspace, dashboard_id: UUID
) -> Dashboard:
    dashboard = await get_by_public_id(session, Dashboard, dashboard_id)
    if dashboard is None or dashboard.workspace_id != workspace.pk:
        raise not_found("dashboards", "Dashboard")
    return dashboard


async def read_dashboard(session: AsyncSession, dashboard: Dashboard) -> DashboardDetailRead:
    pages = await repo.list_pages(session, dashboard.pk)
    cards = await repo.list_cards(session, [page.pk for page in pages])
    by_page: dict[int, list[CardRead]] = {page.pk: [] for page in pages}
    for card, question_public_id in cards:
        by_page[card.page_id].append(_card_read(card, question_public_id))
    return DashboardDetailRead(
        **_dashboard_read(dashboard).model_dump(),
        pages=[
            PageRead(
                id=page.public_id, name=page.name, position=page.position, cards=by_page[page.pk]
            )
            for page in pages
        ],
    )


async def create_dashboard(
    session: AsyncSession, workspace: Workspace, data: DashboardCreate
) -> DashboardDetailRead:
    """A new dashboard starts with one page so cards can be added straight away."""
    dashboard = Dashboard(workspace_id=workspace.pk, name=data.name, description=data.description)
    session.add(dashboard)
    await flush(session)
    session.add(DashboardPage(dashboard_id=dashboard.pk, name="Overview", position=0))
    await commit(session)
    return await read_dashboard(session, dashboard)


async def update_dashboard(
    session: AsyncSession, dashboard: Dashboard, data: DashboardUpdate
) -> DashboardRead:
    if data.name is not None:
        dashboard.name = data.name
    if "description" in data.model_fields_set:
        dashboard.description = data.description
    if data.filters is not None:
        dashboard.filters = [f.model_dump() for f in data.filters]
    if "refresh_seconds" in data.model_fields_set:
        _check_refresh(data.refresh_seconds)
        dashboard.refresh_seconds = data.refresh_seconds
    session.add(dashboard)
    await commit(session)
    return _dashboard_read(dashboard)


async def delete_dashboard(session: AsyncSession, dashboard: Dashboard) -> None:
    await session.delete(dashboard)
    await commit(session)


# ── pages ────────────────────────────────────────────────────────────────────


async def get_page(session: AsyncSession, dashboard: Dashboard, page_id: UUID) -> DashboardPage:
    page = await get_by_public_id(session, DashboardPage, page_id)
    if page is None or page.dashboard_id != dashboard.pk:
        raise not_found("dashboards", "Page")
    return page


async def create_page(session: AsyncSession, dashboard: Dashboard, data: PageCreate) -> PageRead:
    position = await repo.count_pages(session, dashboard.pk)
    page = DashboardPage(dashboard_id=dashboard.pk, name=data.name, position=position)
    session.add(page)
    await commit(session)
    return PageRead(id=page.public_id, name=page.name, position=page.position, cards=[])


async def update_page(session: AsyncSession, page: DashboardPage, data: PageUpdate) -> PageRead:
    if data.name is not None:
        page.name = data.name
    if data.position is not None:
        page.position = data.position
    session.add(page)
    await commit(session)
    cards = await repo.list_cards(session, [page.pk])
    return PageRead(
        id=page.public_id,
        name=page.name,
        position=page.position,
        cards=[_card_read(card, question_public_id) for card, question_public_id in cards],
    )


async def duplicate_page(
    session: AsyncSession, dashboard: Dashboard, page: DashboardPage
) -> PageRead:
    """Copy a page and its cards (same layout) to the end of the dashboard."""
    position = await repo.count_pages(session, dashboard.pk)
    copy = DashboardPage(
        dashboard_id=dashboard.pk, name=f"{page.name} (copy)"[:120], position=position
    )
    session.add(copy)
    await flush(session)
    for card, _ in await repo.list_cards(session, [page.pk]):
        session.add(
            Card(
                page_id=copy.pk,
                kind=card.kind,
                question_id=card.question_id,
                title=card.title,
                body=card.body,
                url=card.url,
                layout=dict(card.layout),
                visualisation=None if card.visualisation is None else dict(card.visualisation),
                parameter_mappings=dict(card.parameter_mappings),
            )
        )
    await commit(session)
    cards = await repo.list_cards(session, [copy.pk])
    return PageRead(
        id=copy.public_id,
        name=copy.name,
        position=copy.position,
        cards=[_card_read(card, question_public_id) for card, question_public_id in cards],
    )


async def delete_page(session: AsyncSession, dashboard: Dashboard, page: DashboardPage) -> None:
    if await repo.count_pages(session, dashboard.pk) <= 1:
        raise AppError(
            status=HTTPStatus.CONFLICT,
            code="dashboards.last_page",
            title="A dashboard keeps at least one page",
        )
    await session.delete(page)
    await commit(session)


# ── cards ────────────────────────────────────────────────────────────────────


async def get_card(session: AsyncSession, page: DashboardPage, card_id: UUID) -> Card:
    card = await get_by_public_id(session, Card, card_id)
    if card is None or card.page_id != page.pk:
        raise not_found("dashboards", "Card")
    return card


async def create_card(
    session: AsyncSession, workspace: Workspace, page: DashboardPage, data: CardCreate
) -> CardRead:
    question: Question | None = None
    if data.question_id is not None:
        question = await get_question(session, workspace, data.question_id)
    card = Card(
        page_id=page.pk,
        kind=data.kind or "text",
        question_id=None if question is None else question.pk,
        title=data.title,
        body=data.body,
        url=data.url,
        layout=data.layout.to_json(),
        visualisation=None if data.visualisation is None else data.visualisation.to_json(),
        parameter_mappings=dict(data.parameter_mappings),
    )
    session.add(card)
    await commit(session)
    return _card_read(card, data.question_id)


async def _card_question_id(session: AsyncSession, card: Card) -> UUID | None:
    if card.question_id is None:
        return None
    question = await session.get(Question, card.question_id)
    return None if question is None else question.public_id


async def update_card(session: AsyncSession, card: Card, data: CardUpdate) -> CardRead:
    """Fields left out stay as they are; `title` and `visualisation` may be set to null."""
    sent = data.model_fields_set
    if "title" in sent:
        card.title = data.title
    if data.body is not None and card.kind in ("text", "heading"):
        card.body = data.body
    if data.url is not None and card.kind == "link":
        card.url = data.url
    if data.parameter_mappings is not None:
        card.parameter_mappings = dict(data.parameter_mappings)
    if data.layout is not None:
        card.layout = data.layout.to_json()
    if "visualisation" in sent:
        card.visualisation = None if data.visualisation is None else data.visualisation.to_json()
    session.add(card)
    await commit(session)
    return _card_read(card, await _card_question_id(session, card))


async def delete_card(session: AsyncSession, card: Card) -> None:
    await session.delete(card)
    await commit(session)


async def move_card(
    session: AsyncSession, card: Card, target: DashboardPage
) -> CardRead:
    """Move a card to another page, dropping it in a fresh row at the bottom so it never lands on
    top of an existing card."""
    existing = await repo.list_cards(session, [target.pk])
    bottom = max((c.layout["y"] + c.layout["h"] for c, _ in existing), default=0)
    layout = dict(card.layout)
    layout["x"] = 0
    layout["y"] = bottom
    card.page_id = target.pk
    card.layout = layout
    session.add(card)
    await commit(session)
    return _card_read(card, await _card_question_id(session, card))


async def save_layout(
    session: AsyncSession, page: DashboardPage, data: PageLayoutUpdate
) -> PageRead:
    for item in data.items:
        card = await get_card(session, page, item.card_id)
        card.layout = item.layout.to_json()
        session.add(card)
    await commit(session)
    cards = await repo.list_cards(session, [page.pk])
    return PageRead(
        id=page.public_id,
        name=page.name,
        position=page.position,
        cards=[_card_read(card, question_public_id) for card, question_public_id in cards],
    )
