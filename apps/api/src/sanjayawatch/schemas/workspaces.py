"""Workspace and environment schemas."""

from datetime import datetime
from typing import Annotated, Self
from uuid import UUID

from pydantic import BaseModel, Field

from sanjayawatch.models import Environment, Workspace
from sanjayawatch.schemas.display import DisplaySettings

Name = Annotated[str, Field(min_length=1, max_length=80)]
Slug = Annotated[str, Field(min_length=1, max_length=80, pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$")]
Color = Annotated[str, Field(max_length=40, pattern=r"^oklch\([0-9.% /a-z-]+\)$")]


class WorkspaceCreate(BaseModel):
    name: Name
    slug: Slug | None = None


ThemeColor = Annotated[
    str, Field(max_length=60, pattern=r"^oklch\(\s*[0-9.]+%?\s+[0-9.]+\s+[0-9.]+\s*\)$")
]


class WorkspaceUpdate(BaseModel):
    """Fields left out stay as they are; `theme_color: null` returns to the default theme."""

    name: Name | None = None
    theme_color: ThemeColor | None = None
    display_settings: DisplaySettings | None = None


class WorkspaceRead(BaseModel):
    id: UUID
    name: str
    slug: str
    theme_color: str | None
    display_settings: DisplaySettings
    created_at: datetime

    @classmethod
    def from_row(cls, row: Workspace) -> Self:
        return cls(
            id=row.public_id,
            name=row.name,
            slug=row.slug,
            theme_color=row.theme_color,
            display_settings=DisplaySettings.model_validate(row.display_settings),
            created_at=row.created_at,
        )


class EnvironmentCreate(BaseModel):
    name: Name
    slug: Slug | None = None
    color: Color | None = None
    is_protected: bool = False
    is_default: bool = False


class EnvironmentUpdate(BaseModel):
    name: Name | None = None
    color: Color | None = None
    position: Annotated[int, Field(ge=0)] | None = None
    is_protected: bool | None = None
    is_default: bool | None = None
    display_settings: DisplaySettings | None = None


class EnvironmentRead(BaseModel):
    id: UUID
    name: str
    slug: str
    color: str
    position: int
    is_protected: bool
    is_default: bool
    display_settings: DisplaySettings

    @classmethod
    def from_row(cls, row: Environment) -> Self:
        return cls(
            id=row.public_id,
            name=row.name,
            slug=row.slug,
            color=row.color,
            position=row.position,
            is_protected=row.is_protected,
            is_default=row.is_default,
            display_settings=DisplaySettings.model_validate(row.display_settings),
        )
