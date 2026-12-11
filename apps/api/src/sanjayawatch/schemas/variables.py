"""SQL variable declarations and the values sent with a run."""

from typing import Annotated, Literal, Self

from pydantic import BaseModel, Field, model_validator

from sanjayawatch.services.sql_template import Variable

VariableName = Annotated[str, Field(pattern=r"^[A-Za-z_][A-Za-z0-9_]*$", max_length=60)]
type ParameterValue = str | int | float | None
Parameters = Annotated[dict[VariableName, ParameterValue], Field(max_length=40)]


class VariableSpec(BaseModel):
    """A `{{name}}` in a query: its type, label, default and whether it must have a value."""

    name: VariableName
    type: Literal["text", "number", "date", "timestamp"] = "text"
    label: Annotated[str, Field(max_length=80)] | None = None
    default: Annotated[str, Field(max_length=1000)] | None = None
    required: bool = False

    def to_variable(self) -> Variable:
        return Variable(
            name=self.name, type=self.type, default=self.default, required=self.required
        )

    def to_json(self) -> dict[str, str | bool | None]:
        return self.model_dump()


VariableList = Annotated[list[VariableSpec], Field(max_length=20)]


class HasVariables(BaseModel):
    @model_validator(mode="after")
    def _unique_names(self) -> Self:
        names = [v.name for v in getattr(self, "parameters", None) or []]
        if len(names) != len(set(names)):
            raise ValueError("variable names must be unique")
        return self
