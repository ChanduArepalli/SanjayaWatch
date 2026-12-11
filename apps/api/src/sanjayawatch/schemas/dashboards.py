"""Question, dashboard, page and card schemas."""

from datetime import datetime
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import BaseModel, Field, model_validator

from sanjayawatch.models.dashboards import JsonObject
from sanjayawatch.schemas.connections import QueryResultRead
from sanjayawatch.schemas.variables import HasVariables, Parameters, VariableList, VariableSpec

Title = Annotated[str, Field(min_length=1, max_length=160)]
Description = Annotated[str, Field(max_length=500)]
Sql = Annotated[str, Field(min_length=1, max_length=100_000)]
RefreshSeconds = Annotated[int, Field(ge=1, le=86_400)]
GRID_COLUMNS = 12


ColumnName = Annotated[str, Field(max_length=120)]
CellText = Annotated[str, Field(max_length=120)]


class CompositeCell(BaseModel):
    """One token inside a composite-column row: either a source column or a literal value.

    Exactly one of `column` / `text` carries meaning. `column` prints that result column's
    value; `text` prints a fixed string (a separator, a label, a unit) between columns.
    """

    column: ColumnName | None = None
    text: CellText | None = None

    @model_validator(mode="after")
    def _exactly_one(self) -> Self:
        if bool(self.column) == bool(self.text):
            raise ValueError("a composite cell needs exactly one of column or text")
        return self

    def to_json(self) -> JsonObject:
        if self.column:
            return {"column": self.column}
        return {"text": self.text}


# A row is a set of cells shown side by side on one line; rows stack top to bottom.
CompositeRow = Annotated[list[CompositeCell], Field(min_length=1, max_length=6)]


class CompositeColumn(BaseModel):
    """A custom table column that composes several source columns and literals into a small
    layout: cells sit side by side within a row, and rows stack one under another."""

    label: Annotated[str, Field(max_length=120)] = ""
    rows: Annotated[list[CompositeRow], Field(min_length=1, max_length=6)]

    def to_json(self) -> JsonObject:
        return {
            "label": self.label,
            "rows": [[cell.to_json() for cell in row] for row in self.rows],
        }


class DetailField(BaseModel):
    """One field shown in the row-detail modal: a returned column, an optional custom label, and
    how to render its value."""

    column: ColumnName
    label: Annotated[str, Field(max_length=120)] | None = None
    type: Literal["text", "code", "image", "pdf", "link"] = "text"

    def to_json(self) -> JsonObject:
        return {"column": self.column, "label": self.label, "type": self.type}


class RowDetail(BaseModel):
    """Click-through detail view for a table. When enabled, clicking a row opens a modal that runs
    `query` with the clicked row's values bound to its {{variables}} (via `param_columns`), then
    shows the returned row as labelled fields. Connections are never stored here — only a source
    public id to run against (null = the question's own source)."""

    enabled: bool = False
    title: Annotated[str, Field(max_length=160)] = ""
    source_id: Annotated[str, Field(max_length=64)] | None = None
    query: Annotated[str, Field(max_length=100_000)] = ""
    # {{variable}} name -> clicked-row column name.
    param_columns: Annotated[dict[str, ColumnName], Field(max_length=24)] = Field(
        default_factory=dict
    )
    # How to render each returned column; empty = show every column as text.
    fields: Annotated[list[DetailField], Field(max_length=60)] = Field(default_factory=list)

    def to_json(self) -> JsonObject:
        return {
            "enabled": self.enabled,
            "title": self.title,
            "source_id": self.source_id,
            "query": self.query,
            "param_columns": dict(self.param_columns),
            "fields": [f.to_json() for f in self.fields],
        }


class ConditionalRule(BaseModel):
    """Colour a table row or cell (or a card/chart background) when a column's value matches. Rules
    are evaluated in order; the first row-target match wins for the row, likewise per cell."""

    column: ColumnName
    op: Literal["eq", "ne", "gt", "gte", "lt", "lte", "contains", "empty", "not_empty"] = "eq"
    value: Annotated[str, Field(max_length=200)] = ""
    style: Literal["neutral", "info", "success", "warning", "danger"] = "warning"
    target: Literal["row", "cell"] = "row"

    def to_json(self) -> JsonObject:
        return {
            "column": self.column,
            "op": self.op,
            "value": self.value,
            "style": self.style,
            "target": self.target,
        }


class Visualisation(BaseModel):
    """How a result is drawn. `x`, `y` and `series` are result column names."""

    type: Literal["table", "line", "area", "bar", "pie", "stat"] = "table"
    x: str | None = None
    y: list[str] = Field(default_factory=list, max_length=12)
    series: str | None = None
    stacked: bool = False
    unit: Annotated[str, Field(max_length=16)] | None = None
    decimals: Annotated[int, Field(ge=0, le=6)] | None = None
    # Table view only: groups of result-column names rendered stacked (one under another) in a
    # single table column. Each group may hold a few columns.
    column_groups: Annotated[
        list[
            Annotated[
                list[Annotated[str, Field(max_length=120)]], Field(min_length=1, max_length=4)
            ]
        ],
        Field(max_length=24),
    ] = Field(default_factory=list)
    # Table view only: show the source column name beside each value inside a stacked /
    # composite column. Turn off for a clean, label-free cell.
    stack_labels: bool = True
    # Table view only: custom columns that arrange source columns and literal text into rows
    # of side-by-side cells (e.g. first_name + last_name on one line, city on the next).
    composite_columns: Annotated[list[CompositeColumn], Field(max_length=24)] = Field(
        default_factory=list
    )
    # Table view only: result columns whose value is an image URL — rendered as a small image /
    # icon instead of the raw URL text, including inside a stacked or composite column.
    image_columns: Annotated[list[ColumnName], Field(max_length=24)] = Field(default_factory=list)
    # Table view only: result columns rendered as a pill / badge instead of plain text (status,
    # type, role …). Works in stacked and composite columns too.
    badge_columns: Annotated[list[ColumnName], Field(max_length=24)] = Field(default_factory=list)
    # Table view only: result columns that show copy + view-details affordances on hover (long
    # ids, tokens, JSON). The cell truncates with a tooltip; hover reveals copy and expand icons.
    copy_columns: Annotated[list[ColumnName], Field(max_length=24)] = Field(default_factory=list)
    # Table view only: desired left-to-right order of displayed columns, by the name of each
    # column's representative (its own name, or a group/composite's first column). Columns not
    # listed keep their query order, after the listed ones.
    column_order: Annotated[list[ColumnName], Field(max_length=100)] = Field(default_factory=list)
    # Table view only: click-through detail modal for a row.
    row_detail: RowDetail | None = None
    # Conditional formatting: colour rows / cells (table) or the card/chart background by value.
    conditional_rules: Annotated[list[ConditionalRule], Field(max_length=40)] = Field(
        default_factory=list
    )

    def to_json(self) -> JsonObject:
        return {
            "type": self.type,
            "x": self.x,
            "y": list(self.y),
            "series": self.series,
            "stacked": self.stacked,
            "unit": self.unit,
            "decimals": self.decimals,
            "column_groups": [list(group) for group in self.column_groups],
            "stack_labels": self.stack_labels,
            "composite_columns": [col.to_json() for col in self.composite_columns],
            "image_columns": list(self.image_columns),
            "badge_columns": list(self.badge_columns),
            "copy_columns": list(self.copy_columns),
            "column_order": list(self.column_order),
            "row_detail": None if self.row_detail is None else self.row_detail.to_json(),
            "conditional_rules": [r.to_json() for r in self.conditional_rules],
        }


class QuestionCreate(HasVariables):
    name: Title
    description: Description | None = None
    query: Sql
    # Omit to follow the primary database of the selected environment.
    source_id: UUID | None = None
    visualisation: Visualisation = Field(default_factory=Visualisation)
    # How often viewers re-run the query. Omit for manual refresh only.
    refresh_seconds: RefreshSeconds | None = None
    parameters: VariableList = Field(default_factory=list)


class QuestionUpdate(HasVariables):
    name: Title | None = None
    description: Description | None = None
    query: Sql | None = None
    source_id: UUID | None = None
    visualisation: Visualisation | None = None
    refresh_seconds: RefreshSeconds | None = None
    parameters: VariableList | None = None


class QuestionRead(BaseModel):
    id: UUID
    name: str
    description: str | None
    query: str
    source_id: UUID | None
    visualisation: Visualisation
    refresh_seconds: int | None
    parameters: list[VariableSpec]
    updated_at: datetime


class QuestionRunRequest(BaseModel):
    """Values for the question's variables. `fresh` skips the shared cache (manual refresh)."""

    values: Parameters = Field(default_factory=dict)
    fresh: bool = False
    # The interval this viewer refreshes on, when it differs from the question's own (a
    # dashboard-wide setting). Results are cached for no longer than this.
    refresh_seconds: RefreshSeconds | None = None


class QuestionRunRead(QueryResultRead):
    question_id: UUID
    visualisation: Visualisation
    refresh_seconds: int | None


class CardLayout(BaseModel):
    """Position on the 12-column grid, in grid units."""

    x: Annotated[int, Field(ge=0, lt=GRID_COLUMNS)] = 0
    y: Annotated[int, Field(ge=0, le=10_000)] = 0
    w: Annotated[int, Field(ge=1, le=GRID_COLUMNS)] = 6
    h: Annotated[int, Field(ge=1, le=40)] = 4

    @model_validator(mode="after")
    def _fits_grid(self) -> Self:
        if self.x + self.w > GRID_COLUMNS:
            raise ValueError(f"x + w must not exceed {GRID_COLUMNS}")
        return self

    def to_json(self) -> dict[str, int]:
        return {"x": self.x, "y": self.y, "w": self.w, "h": self.h}


CardKind = Literal["question", "text", "heading", "link"]
Url = Annotated[str, Field(max_length=2000, pattern=r"^https?://[^\s]+$")]
Mappings = Annotated[
    dict[Annotated[str, Field(max_length=60)], Annotated[str, Field(max_length=60)]],
    Field(max_length=40),
]


class CardCreate(BaseModel):
    """question: `question_id` · text: `body` · heading: `title` · link: `url` (+ `title`)."""

    kind: CardKind | None = None
    question_id: UUID | None = None
    title: Title | None = None
    body: Annotated[str, Field(max_length=20_000)] | None = None
    url: Url | None = None
    layout: CardLayout = Field(default_factory=CardLayout)
    visualisation: Visualisation | None = None
    parameter_mappings: Mappings = Field(default_factory=dict)

    @model_validator(mode="after")
    def _fields_match_kind(self) -> Self:
        if self.kind is None:
            self.kind = "question" if self.question_id is not None else "text"
        needs = {
            "question": self.question_id is not None and self.body is None and self.url is None,
            "text": self.body is not None and self.question_id is None and self.url is None,
            "heading": self.title is not None and self.question_id is None and self.url is None,
            "link": self.url is not None and self.question_id is None,
        }
        if not needs[self.kind]:
            raise ValueError(
                "question cards need question_id, text cards need body, heading cards need "
                "title, link cards need url"
            )
        return self


class CardUpdate(BaseModel):
    title: Title | None = None
    body: Annotated[str, Field(max_length=20_000)] | None = None
    url: Url | None = None
    layout: CardLayout | None = None
    visualisation: Visualisation | None = None
    parameter_mappings: Mappings | None = None


class CardRead(BaseModel):
    id: UUID
    kind: CardKind
    question_id: UUID | None
    title: str | None
    body: str | None
    url: str | None
    layout: CardLayout
    visualisation: Visualisation | None
    parameter_mappings: dict[str, str]


class CardMove(BaseModel):
    """Move a card to another page of the same dashboard."""

    page_id: UUID


class CardPlacement(BaseModel):
    card_id: UUID
    layout: CardLayout


class PageLayoutUpdate(BaseModel):
    """New positions for cards of one page, saved together after drag or resize."""

    items: Annotated[list[CardPlacement], Field(min_length=1, max_length=200)]


class PageCreate(BaseModel):
    name: Annotated[str, Field(min_length=1, max_length=120)]


class PageUpdate(BaseModel):
    name: Annotated[str, Field(min_length=1, max_length=120)] | None = None
    position: Annotated[int, Field(ge=0)] | None = None


class PageRead(BaseModel):
    id: UUID
    name: str
    position: int
    cards: list[CardRead]


class DashboardFilter(BaseModel):
    """A filter above the cards. A value filter sets the variable named by its `id` on every card
    (unless a card maps it to another variable). A `time_range` filter instead sets two timestamp
    variables, `since_var` and `until_var`, from a preset or an explicit range."""

    id: Annotated[str, Field(pattern=r"^[A-Za-z_][A-Za-z0-9_]*$", max_length=60)]
    label: Annotated[str, Field(min_length=1, max_length=80)]
    type: Literal["text", "number", "date", "select", "time_range"] = "text"
    default: Annotated[str, Field(max_length=1000)] | None = None
    # select only: the dropdown options.
    options: Annotated[list[Annotated[str, Field(max_length=200)]], Field(max_length=100)] = Field(
        default_factory=list
    )
    # time_range only: the two {{variables}} it fills (defaults "since" / "until").
    since_var: Annotated[str, Field(pattern=r"^[A-Za-z_][A-Za-z0-9_]*$", max_length=60)] = "since"
    until_var: Annotated[str, Field(pattern=r"^[A-Za-z_][A-Za-z0-9_]*$", max_length=60)] = "until"


class DashboardCreate(BaseModel):
    name: Title
    description: Description | None = None


class DashboardUpdate(BaseModel):
    """Fields left out stay as they are; `refresh_seconds: null` returns to per-query refresh."""

    name: Title | None = None
    description: Description | None = None
    filters: Annotated[list[DashboardFilter], Field(max_length=12)] | None = None
    refresh_seconds: RefreshSeconds | None = None

    @model_validator(mode="after")
    def _unique_filter_ids(self) -> Self:
        ids = [f.id for f in self.filters or []]
        if len(ids) != len(set(ids)):
            raise ValueError("filter ids must be unique")
        return self


class DashboardRead(BaseModel):
    id: UUID
    name: str
    description: str | None
    filters: list[DashboardFilter]
    refresh_seconds: int | None
    updated_at: datetime


class DashboardDetailRead(DashboardRead):
    pages: list[PageRead]
