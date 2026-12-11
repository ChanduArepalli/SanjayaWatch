"""Shareable export bundles for saved queries and dashboards.

A bundle carries the query, visualisation, layout and the *names* of the sources it uses — never a
connection, host, credential or environment mapping. On import, each source name is matched to a
source in the target workspace (created without a connection if it is new), so the recipient
connects their own databases. Queries are optional: a "layout" export shares structure only.
"""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, Field

from sanjayawatch.schemas.dashboards import CardLayout, DashboardFilter, Visualisation
from sanjayawatch.schemas.variables import VariableSpec

FORMAT = "sanjayawatch/v1"
Ref = Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{1,40}$")]
SourceName = Annotated[str, Field(min_length=1, max_length=80)]


class BundleSource(BaseModel):
    name: SourceName
    kind: Literal["database"] = "database"
    engine: Literal["postgresql"] = "postgresql"


class BundleQuestion(BaseModel):
    ref: Ref
    name: Annotated[str, Field(min_length=1, max_length=160)]
    description: Annotated[str, Field(max_length=500)] | None = None
    source: SourceName | None = None  # null = the environment's primary database
    query: Annotated[str, Field(max_length=100_000)] | None = None  # omitted in a layout export
    visualisation: Visualisation = Field(default_factory=Visualisation)
    refresh_seconds: Annotated[int, Field(ge=1, le=86_400)] | None = None
    parameters: list[VariableSpec] = Field(default_factory=list)


class BundleCard(BaseModel):
    kind: Literal["question", "text", "heading", "link"] = "question"
    question_ref: Ref | None = None
    title: Annotated[str, Field(max_length=160)] | None = None
    body: Annotated[str, Field(max_length=20_000)] | None = None
    url: Annotated[str, Field(max_length=2000)] | None = None
    layout: CardLayout = Field(default_factory=CardLayout)
    visualisation: Visualisation | None = None
    parameter_mappings: dict[str, str] = Field(default_factory=dict)


class BundlePage(BaseModel):
    name: Annotated[str, Field(min_length=1, max_length=120)]
    position: int = 0
    cards: Annotated[list[BundleCard], Field(max_length=200)] = Field(default_factory=list)


class BundleDashboard(BaseModel):
    name: Annotated[str, Field(min_length=1, max_length=160)]
    description: Annotated[str, Field(max_length=500)] | None = None
    filters: list[DashboardFilter] = Field(default_factory=list)
    refresh_seconds: Annotated[int, Field(ge=1, le=86_400)] | None = None
    pages: Annotated[list[BundlePage], Field(min_length=1, max_length=50)]


class Bundle(BaseModel):
    format: Literal["sanjayawatch/v1"] = "sanjayawatch/v1"
    kind: Literal["question", "dashboard", "workspace"]
    mode: Literal["full", "layout"] = "full"
    exported_at: datetime
    sources: Annotated[list[BundleSource], Field(max_length=100)] = Field(default_factory=list)
    questions: Annotated[list[BundleQuestion], Field(max_length=1000)] = Field(default_factory=list)
    # A single dashboard (kind="dashboard"); or many (kind="workspace").
    dashboard: BundleDashboard | None = None
    dashboards: Annotated[list[BundleDashboard], Field(max_length=200)] = Field(
        default_factory=list
    )


class ImportResult(BaseModel):
    kind: Literal["question", "dashboard", "workspace"]
    dashboard_id: str | None = None
    dashboard_ids: list[str] = Field(default_factory=list)
    question_ids: list[str] = Field(default_factory=list)
    created_sources: list[str] = Field(default_factory=list)
