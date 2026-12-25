from datetime import UTC, datetime
from decimal import Decimal
import uuid

from pydantic import BaseModel, ConfigDict, Field, field_serializer, field_validator


def _to_camel(value: str) -> str:
    first, *rest = value.split("_")
    return first + "".join(word[:1].upper() + word[1:] for word in rest)


class _CatalogSchema(BaseModel):
    model_config = ConfigDict(
        populate_by_name=True,
        from_attributes=True,
        alias_generator=_to_camel,
        serialize_by_alias=True,
    )

    @field_serializer("created_at", "updated_at", check_fields=False)
    def serialize_timestamp(self, value: datetime) -> str:
        if value.tzinfo is None:
            value = value.replace(tzinfo=UTC)
        else:
            value = value.astimezone(UTC)
        return value.isoformat()


class CompanyCreate(_CatalogSchema):
    name: str = Field(min_length=1, max_length=200)
    discount_percent: Decimal = Field(alias="discountPercent", ge=0, le=100, allow_inf_nan=False)
    priority: Decimal | None = Field(
        default=None,
        allow_inf_nan=False,
        gt=0,
        multiple_of=Decimal("0.01"),
        lt=10_000_000_000,
    )

    @field_validator("name", mode="before")
    @classmethod
    def trim_name(cls, value):
        return value.strip() if isinstance(value, str) else value


class CompanyPatch(_CatalogSchema):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    discount_percent: Decimal | None = Field(
        default=None, alias="discountPercent", ge=0, le=100, allow_inf_nan=False
    )
    priority: Decimal | None = Field(
        default=None,
        allow_inf_nan=False,
        gt=0,
        multiple_of=Decimal("0.01"),
        lt=10_000_000_000,
    )

    @field_validator("name", mode="before")
    @classmethod
    def trim_name(cls, value):
        return value.strip() if isinstance(value, str) else value


class CatalogItemCreate(_CatalogSchema):
    article_number: str = Field(min_length=1, max_length=160)
    description: str = Field(min_length=1)
    ean: str = Field(min_length=1, max_length=64)
    netto_price: Decimal = Field(ge=0, allow_inf_nan=False)

    @field_validator("article_number", "description", "ean", mode="before")
    @classmethod
    def trim_required_text(cls, value):
        return value.strip() if isinstance(value, str) else value


class CatalogItemPatch(_CatalogSchema):
    article_number: str | None = Field(default=None, min_length=1, max_length=160)
    description: str | None = Field(default=None, min_length=1)
    ean: str | None = Field(default=None, min_length=1, max_length=64)
    netto_price: Decimal | None = Field(default=None, ge=0, allow_inf_nan=False)

    @field_validator("article_number", "description", "ean", mode="before")
    @classmethod
    def trim_required_text(cls, value):
        return value.strip() if isinstance(value, str) else value


class CompanyResponse(_CatalogSchema):
    id: uuid.UUID
    name: str
    discount_percent: Decimal
    priority: Decimal
    item_count: int
    created_at: datetime
    updated_at: datetime


class DuplicateEanCountResponse(_CatalogSchema):
    duplicate_ean_count: int


class CatalogItemResponse(_CatalogSchema):
    id: uuid.UUID
    company_id: uuid.UUID
    article_number: str
    description: str
    ean: str
    netto_price: Decimal
    created_at: datetime
    updated_at: datetime
