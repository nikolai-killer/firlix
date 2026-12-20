from decimal import Decimal

from pydantic import BaseModel, Field


class ImportRow(BaseModel):
    """A fully parsed catalog row that can be previewed or submitted to commit."""

    article_number: str = Field(min_length=1)
    description: str = Field(min_length=1)
    ean: str = Field(min_length=1)
    netto_price: Decimal = Field(ge=0, allow_inf_nan=False)


class ImportRowOutcome(BaseModel):
    """The validation result for one source CSV data record."""

    line_number: int
    item: ImportRow | None = None
    raw_values: dict[str, str] = Field(default_factory=dict)
    valid: bool
    errors: list[str] = Field(default_factory=list)


class ImportParseResult(BaseModel):
    """File-level validation and ordered row outcomes for an import preview."""

    rows: list[ImportRowOutcome] = Field(default_factory=list)
    errors: list[str] = Field(default_factory=list)

    @property
    def accepted_rows(self) -> list[ImportRow]:
        """Return parsed rows eligible for commit, preserving source order."""

        return [
            outcome.item
            for outcome in self.rows
            if outcome.valid and outcome.item is not None
        ]

    @property
    def rejected_rows(self) -> list[ImportRowOutcome]:
        """Return every invalid data record, preserving source order."""

        return [outcome for outcome in self.rows if not outcome.valid]
