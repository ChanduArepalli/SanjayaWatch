"""Reusable SQL snippet schemas."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

# A snippet name must be a plain identifier so it can be referenced as {{snippet: name}}.
SnippetName = Field(min_length=1, max_length=120, pattern=r"^[A-Za-z_][A-Za-z0-9_]*$")
SnippetBody = Field(min_length=1, max_length=20_000)


class SnippetCreate(BaseModel):
    name: str = SnippetName
    description: str | None = Field(default=None, max_length=500)
    content: str = SnippetBody


class SnippetUpdate(BaseModel):
    name: str | None = Field(
        default=None, min_length=1, max_length=120, pattern=r"^[A-Za-z_][A-Za-z0-9_]*$"
    )
    description: str | None = Field(default=None, max_length=500)
    content: str | None = Field(default=None, min_length=1, max_length=20_000)


class SnippetRead(BaseModel):
    id: UUID
    name: str
    description: str | None
    content: str
    updated_at: datetime
