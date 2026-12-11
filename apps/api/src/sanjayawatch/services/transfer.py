"""Build and apply export bundles (schemas/transfer.py)."""

from http import HTTPStatus

from sqlmodel.ext.asyncio.session import AsyncSession

from sanjayawatch.core.dates import utc_now
from sanjayawatch.core.errors import AppError
from sanjayawatch.models import Card, Dashboard, DashboardPage, Question, Source, Workspace
from sanjayawatch.repositories import connections as connections_repo
from sanjayawatch.repositories import dashboards as repo
from sanjayawatch.repositories.common import commit, flush
from sanjayawatch.schemas.dashboards import CardLayout, DashboardFilter, Visualisation
from sanjayawatch.schemas.transfer import (
    Bundle,
    BundleCard,
    BundleDashboard,
    BundlePage,
    BundleQuestion,
    BundleSource,
    ImportResult,
)
from sanjayawatch.schemas.variables import VariableSpec
from sanjayawatch.services import audit


async def _source_names(session: AsyncSession, workspace_id: int) -> dict[int, str]:
    return {s.pk: s.name for s in await connections_repo.list_sources(session, workspace_id)}


def _bundle_question(
    question: Question, source_name: str | None, *, include_query: bool
) -> BundleQuestion:
    return BundleQuestion(
        ref=f"q{question.pk}",
        name=question.name,
        description=question.description,
        source=source_name,
        query=question.query if include_query else None,
        visualisation=Visualisation.model_validate(question.visualisation),
        refresh_seconds=question.refresh_seconds,
        parameters=[VariableSpec.model_validate(p) for p in question.parameters],
    )


async def export_question(
    session: AsyncSession, workspace: Workspace, question: Question, *, include_query: bool
) -> Bundle:
    names = await _source_names(session, workspace.pk)
    source_name = names.get(question.source_id) if question.source_id is not None else None
    bundle_source = [BundleSource(name=source_name)] if source_name is not None else []
    return Bundle(
        kind="question",
        mode="full" if include_query else "layout",
        exported_at=utc_now(),
        sources=bundle_source,
        questions=[_bundle_question(question, source_name, include_query=include_query)],
    )


async def _bundle_dashboard(
    session: AsyncSession, dashboard: Dashboard
) -> tuple[BundleDashboard, set[int]]:
    """Build the layout for one dashboard and report which question ids its cards reference."""
    pages = await repo.list_pages(session, dashboard.pk)
    cards = await repo.list_cards(session, [page.pk for page in pages])
    referenced: set[int] = {card.question_id for card, _ in cards if card.question_id is not None}

    by_page: dict[int, list[BundleCard]] = {page.pk: [] for page in pages}
    for card, _ in cards:
        by_page[card.page_id].append(
            BundleCard(
                kind=card.kind,
                question_ref=f"q{card.question_id}" if card.question_id is not None else None,
                title=card.title,
                body=card.body,
                url=card.url,
                layout=CardLayout.model_validate(card.layout),
                visualisation=(
                    None
                    if card.visualisation is None
                    else Visualisation.model_validate(card.visualisation)
                ),
                parameter_mappings=dict(card.parameter_mappings),
            )
        )
    spec = BundleDashboard(
        name=dashboard.name,
        description=dashboard.description,
        filters=[DashboardFilter.model_validate(f) for f in dashboard.filters],
        refresh_seconds=dashboard.refresh_seconds,
        pages=[
            BundlePage(name=page.name, position=page.position, cards=by_page[page.pk])
            for page in pages
        ],
    )
    return spec, referenced


def _bundle_questions(
    questions: list[Question], names: dict[int, str], *, include_query: bool
) -> tuple[list[BundleQuestion], set[str]]:
    bundle_questions = [
        _bundle_question(
            q,
            names.get(q.source_id) if q.source_id is not None else None,
            include_query=include_query,
        )
        for q in questions
    ]
    used = {
        names[q.source_id]
        for q in questions
        if q.source_id is not None and q.source_id in names
    }
    return bundle_questions, used


async def export_dashboard(
    session: AsyncSession, workspace: Workspace, dashboard: Dashboard, *, include_query: bool
) -> Bundle:
    names = await _source_names(session, workspace.pk)
    spec, referenced = await _bundle_dashboard(session, dashboard)
    questions: list[Question] = []
    for qid in referenced:
        row = await session.get(Question, qid)
        if row is not None:
            questions.append(row)
    bundle_questions, used_sources = _bundle_questions(
        questions, names, include_query=include_query
    )
    return Bundle(
        kind="dashboard",
        mode="full" if include_query else "layout",
        exported_at=utc_now(),
        sources=[BundleSource(name=name) for name in sorted(used_sources)],
        questions=bundle_questions,
        dashboard=spec,
    )


async def export_workspace(
    session: AsyncSession, workspace: Workspace, *, include_query: bool
) -> Bundle:
    """Every saved question and every dashboard of the workspace in one bundle. Connections are
    never included — only source names, matched or created on import."""
    names = await _source_names(session, workspace.pk)
    questions = [q for q, _ in await repo.list_questions(session, workspace.pk)]
    bundle_questions, used_sources = _bundle_questions(
        questions, names, include_query=include_query
    )
    specs: list[BundleDashboard] = []
    for dashboard in await repo.list_dashboards(session, workspace.pk):
        spec, _referenced = await _bundle_dashboard(session, dashboard)
        specs.append(spec)
    return Bundle(
        kind="workspace",
        mode="full" if include_query else "layout",
        exported_at=utc_now(),
        sources=[BundleSource(name=name) for name in sorted(used_sources)],
        questions=bundle_questions,
        dashboards=specs,
    )


_PLACEHOLDER = "select 1 as placeholder  -- query was not included in this export"


async def _ensure_sources(
    session: AsyncSession, workspace: Workspace, bundle: Bundle
) -> tuple[dict[str, int], list[str]]:
    """Match each bundle source name to a workspace source; create missing ones (no connection)."""
    existing = {s.name: s.pk for s in await connections_repo.list_sources(session, workspace.pk)}
    created: list[str] = []
    needed = {s.name for s in bundle.sources} | {
        q.source for q in bundle.questions if q.source is not None
    }
    for name in sorted(needed):
        if name not in existing:
            source = Source(workspace_id=workspace.pk, name=name)
            session.add(source)
            await flush(session)
            existing[name] = source.pk
            created.append(name)
            audit.record(session, action="source.created", target=source, workspace_id=workspace.pk)
    return existing, created


async def import_bundle(
    session: AsyncSession, workspace: Workspace, bundle: Bundle
) -> ImportResult:
    if bundle.format != "sanjayawatch/v1":
        raise AppError(
            status=HTTPStatus.UNPROCESSABLE_ENTITY,
            code="transfer.unknown_format",
            title="Unrecognised export format",
        )
    sources, created = await _ensure_sources(session, workspace, bundle)

    ref_to_id: dict[str, int] = {}
    for bundle_question in bundle.questions:
        source_id = sources.get(bundle_question.source) if bundle_question.source else None
        question = Question(
            workspace_id=workspace.pk,
            source_id=source_id,
            name=bundle_question.name,
            description=bundle_question.description,
            query=bundle_question.query or _PLACEHOLDER,
            visualisation=bundle_question.visualisation.to_json(),
            refresh_seconds=bundle_question.refresh_seconds,
            parameters=[p.to_json() for p in bundle_question.parameters],
        )
        session.add(question)
        await flush(session)
        ref_to_id[bundle_question.ref] = question.pk

    question_public_ids = [
        str((await session.get(Question, i)).public_id)  # type: ignore[union-attr]
        for i in ref_to_id.values()
    ]

    if bundle.kind == "question":
        await commit(session)
        return ImportResult(
            kind="question", question_ids=question_public_ids, created_sources=created
        )

    if bundle.kind == "workspace":
        dashboard_ids: list[str] = []
        for spec in bundle.dashboards:
            dashboard = await _import_dashboard(session, workspace, spec, ref_to_id)
            dashboard_ids.append(str(dashboard.public_id))
        await commit(session)
        return ImportResult(
            kind="workspace",
            dashboard_ids=dashboard_ids,
            question_ids=question_public_ids,
            created_sources=created,
        )

    if bundle.dashboard is None:
        raise AppError(
            status=HTTPStatus.UNPROCESSABLE_ENTITY,
            code="transfer.missing_dashboard",
            title="The bundle has no dashboard",
        )
    dashboard = await _import_dashboard(session, workspace, bundle.dashboard, ref_to_id)
    await commit(session)
    return ImportResult(
        kind="dashboard",
        dashboard_id=str(dashboard.public_id),
        question_ids=question_public_ids,
        created_sources=created,
    )


async def _import_dashboard(
    session: AsyncSession,
    workspace: Workspace,
    spec: BundleDashboard,
    ref_to_id: dict[str, int],
) -> Dashboard:
    dashboard = Dashboard(
        workspace_id=workspace.pk,
        name=spec.name,
        description=spec.description,
        filters=[f.model_dump() for f in spec.filters],
        refresh_seconds=spec.refresh_seconds,
    )
    session.add(dashboard)
    await flush(session)
    for index, page_spec in enumerate(spec.pages):
        page = DashboardPage(dashboard_id=dashboard.pk, name=page_spec.name, position=index)
        session.add(page)
        await flush(session)
        for card_spec in page_spec.cards:
            question_id = (
                ref_to_id.get(card_spec.question_ref)
                if card_spec.question_ref is not None
                else None
            )
            if card_spec.kind == "question" and question_id is None:
                continue  # a card whose question is missing from the bundle is skipped
            session.add(
                Card(
                    page_id=page.pk,
                    kind=card_spec.kind,
                    question_id=question_id,
                    title=card_spec.title,
                    body=card_spec.body,
                    url=card_spec.url,
                    layout=card_spec.layout.to_json(),
                    visualisation=None
                    if card_spec.visualisation is None
                    else card_spec.visualisation.to_json(),
                    parameter_mappings=dict(card_spec.parameter_mappings),
                )
            )
    audit.record(session, action="dashboard.imported", target=dashboard, workspace_id=workspace.pk)
    return dashboard
