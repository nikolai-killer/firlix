from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class _ImportSchema(BaseModel):
    model_config = ConfigDict(populate_by_name=True)


class ImportCommitRow(_ImportSchema):
    line_number: int = Field(alias="lineNumber", gt=0)
    article_number: str = Field(alias="articleNumber", min_length=1, max_length=160)
    description: str = Field(min_length=1)
    ean: str = Field(min_length=1, max_length=64)
    netto_price: Decimal = Field(alias="nettoPrice", ge=0, allow_inf_nan=False)

    @field_validator("article_number", "description", "ean", mode="before")
    @classmethod
    def trim_required_text(cls, value):
        return value.strip() if isinstance(value, str) else value


class ImportCommitRequest(_ImportSchema):
    rows: list[ImportCommitRow] = Field(min_length=1)


class ImportPreviewRow(_ImportSchema):
    line_number: int = Field(alias="lineNumber", gt=0)
    accepted: bool
    values: dict[str, str] = Field(default_factory=dict)
    reason: str | None = None


class ImportPreviewResponse(_ImportSchema):
    rows: list[ImportPreviewRow]
    accepted_count: int = Field(alias="acceptedCount")
    rejected_count: int = Field(alias="rejectedCount")
    ean_overlap_count: int = Field(alias="eanOverlapCount")
    errors: list[str] = Field(default_factory=list)


class ImportCommitResponse(_ImportSchema):
    rows: list[ImportPreviewRow]
    accepted_count: int = Field(alias="acceptedCount")
    rejected_count: int = Field(alias="rejectedCount")
