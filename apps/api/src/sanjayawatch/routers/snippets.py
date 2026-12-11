"""Reusable SQL snippets."""

from http import HTTPStatus
from uuid import UUID

from fastapi import APIRouter, Depends

from sanjayawatch.core.actor import bind_actor
from sanjayawatch.core.db import SessionDep
from sanjayawatch.routers.deps import WorkspaceDep, problems
from sanjayawatch.schemas.snippets import SnippetCreate, SnippetRead, SnippetUpdate
from sanjayawatch.services import snippets as service

router = APIRouter(
    prefix="/api/v1/workspaces/{workspace_id}",
    tags=["snippets"],
    dependencies=[Depends(bind_actor)],
)
SNIPPET = "/snippets/{snippet_id}"


@router.get(
    "/snippets",
    response_model=list[SnippetRead],
    summary="List reusable SQL snippets",
    responses=problems(404),
)
async def list_snippets(workspace: WorkspaceDep, session: SessionDep) -> list[SnippetRead]:
    return await service.list_snippets(session, workspace)


@router.post(
    "/snippets",
    response_model=SnippetRead,
    status_code=HTTPStatus.CREATED,
    summary="Create a snippet",
    responses=problems(404, 409, 422),
)
async def create_snippet(
    data: SnippetCreate, workspace: WorkspaceDep, session: SessionDep
) -> SnippetRead:
    return await service.create_snippet(session, workspace, data)


@router.get(SNIPPET, response_model=SnippetRead, summary="Read a snippet", responses=problems(404))
async def read_snippet(
    snippet_id: UUID, workspace: WorkspaceDep, session: SessionDep
) -> SnippetRead:
    snippet = await service.get_snippet(session, workspace, snippet_id)
    return SnippetRead(
        id=snippet.public_id,
        name=snippet.name,
        description=snippet.description,
        content=snippet.content,
        updated_at=snippet.updated_at,
    )


@router.patch(
    SNIPPET,
    response_model=SnippetRead,
    summary="Update a snippet (edits apply everywhere it is used)",
    responses=problems(404, 409, 422),
)
async def update_snippet(
    snippet_id: UUID, data: SnippetUpdate, workspace: WorkspaceDep, session: SessionDep
) -> SnippetRead:
    snippet = await service.get_snippet(session, workspace, snippet_id)
    return await service.update_snippet(session, workspace, snippet, data)


@router.delete(
    SNIPPET,
    status_code=HTTPStatus.NO_CONTENT,
    summary="Delete a snippet",
    responses=problems(404),
)
async def delete_snippet(snippet_id: UUID, workspace: WorkspaceDep, session: SessionDep) -> None:
    snippet = await service.get_snippet(session, workspace, snippet_id)
    await service.delete_snippet(session, workspace, snippet)
