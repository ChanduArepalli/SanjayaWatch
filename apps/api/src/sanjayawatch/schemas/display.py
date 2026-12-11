"""Display settings: how dates, times and numbers are shown, and the editor's default row limit.

Set at workspace level and, optionally, overridden per environment. Every field is optional at each
level; the UI merges environment over workspace over built-in defaults. Stored as a small JSON
object on each row, so adding a field later needs no migration.
"""

from typing import Literal, Self
from zoneinfo import available_timezones

from pydantic import BaseModel, Field, model_validator

DateStyle = Literal["iso", "medium", "us", "eu"]
TimeStyle = Literal["24h", "12h"]
# Regions that decide number grouping and separators (BCP-47).
NumberLocale = Literal["en-IN", "en-US", "en-GB", "de-DE", "fr-FR", "ja-JP"]
MAX_ROW_LIMIT = 10_000
_ZONES = available_timezones()


class DisplaySettings(BaseModel):
    """A level's own settings. A null field inherits from the level above."""

    timezone: str | None = None  # IANA name, e.g. Asia/Kolkata; null = the viewer's local zone
    date_style: DateStyle | None = None
    time_style: TimeStyle | None = None
    number_locale: NumberLocale | None = None
    row_limit: int | None = Field(default=None, ge=1, le=MAX_ROW_LIMIT)
    # Default auto-refresh interval (seconds) for new queries in the editor. null = no default.
    refresh_seconds: int | None = Field(default=None, ge=1, le=86_400)

    @model_validator(mode="after")
    def _known_timezone(self) -> Self:
        if self.timezone is not None and self.timezone not in _ZONES:
            raise ValueError(f"unknown timezone: {self.timezone}")
        return self

    def to_json(self) -> dict[str, str | int]:
        return {key: value for key, value in self.model_dump().items() if value is not None}
