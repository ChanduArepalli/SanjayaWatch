"""Reusable SQL snippets: CRUD and run-time expansion."""

from uuid import UUID

from sqlmodel.ext.asyncio.session import AsyncSession

from sanjayawatch.models import Snippet, Workspace
from sanjayawatch.repositories import snippets as repo
from sanjayawatch.repositories.common import commit, get_by_public_id, not_found
from sanjayawatch.schemas.snippets import SnippetCreate, SnippetRead, SnippetUpdate
from sanjayawatch.services import audit
from sanjayawatch.services.sql_template import expand_snippets


def _read(snippet: Snippet) -> SnippetRead:
    return SnippetRead(
        id=snippet.public_id,
        name=snippet.name,
        description=snippet.description,
        content=snippet.content,
        updated_at=snippet.updated_at,
    )


async def list_snippets(session: AsyncSession, workspace: Workspace) -> list[SnippetRead]:
    return [_read(s) for s in await repo.list_snippets(session, workspace.pk)]


async def get_snippet(session: AsyncSession, workspace: Workspace, snippet_id: UUID) -> Snippet:
    snippet = await get_by_public_id(session, Snippet, snippet_id)
    if snippet is None or snippet.workspace_id != workspace.pk:
        raise not_found("snippets", "Snippet")
    return snippet


async def create_snippet(
    session: AsyncSession, workspace: Workspace, data: SnippetCreate
) -> SnippetRead:
    snippet = Snippet(
        workspace_id=workspace.pk,
        name=data.name,
        description=data.description,
        content=data.content,
    )
    session.add(snippet)
    audit.record(session, action="snippet.created", target=snippet, workspace_id=workspace.pk)
    await commit(session)
    return _read(snippet)


async def update_snippet(
    session: AsyncSession, workspace: Workspace, snippet: Snippet, data: SnippetUpdate
) -> SnippetRead:
    sent = data.model_fields_set
    if data.name is not None:
        snippet.name = data.name
    if "description" in sent:
        snippet.description = data.description
    if data.content is not None:
        snippet.content = data.content
    session.add(snippet)
    audit.record(session, action="snippet.updated", target=snippet, workspace_id=workspace.pk)
    await commit(session)
    return _read(snippet)


async def delete_snippet(session: AsyncSession, workspace: Workspace, snippet: Snippet) -> None:
    audit.record(session, action="snippet.deleted", target=snippet, workspace_id=workspace.pk)
    await session.delete(snippet)
    await commit(session)


async def expand(session: AsyncSession, workspace_id: int, sql: str) -> str:
    """Expand every {{snippet: name}} in `sql` using this workspace's snippets."""
    bodies = await repo.bodies_by_name(session, workspace_id)
    return expand_snippets(sql, bodies)
