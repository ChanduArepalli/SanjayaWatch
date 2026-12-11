"""Request/response models for log sources and parsed datasets."""

from datetime import datetime
from typing import Annotated, Any
from uuid import UUID

from pydantic import BaseModel, Field


class LogSourceCreate(BaseModel):
    name: Annotated[str, Field(min_length=1, max_length=120)]
    engine: Annotated[str, Field(pattern="^(upload|ssh)$")] = "upload"
    format: Annotated[str, Field(min_length=1, max_length=2000)] = "combined"


class LogSourceUpdate(BaseModel):
    name: Annotated[str, Field(min_length=1, max_length=120)] | None = None
    format: Annotated[str, Field(min_length=1, max_length=2000)] | None = None


class LogSourceRead(BaseModel):
    id: UUID
    name: str
    engine: str
    format: str
    updated_at: datetime


class LogDatasetRead(BaseModel):
    id: UUID
    name: str
    format: str
    rows: int
    parsed_rows: int
    unparsed_rows: int
    bytes: int
    created_at: datetime


class LogQuery(BaseModel):
    sql: Annotated[str, Field(min_length=1, max_length=20_000)]


class LogQueryResult(BaseModel):
    columns: list[str]
    rows: list[list[Any]]
