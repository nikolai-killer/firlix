"""Request and response models for session scanning and summaries."""

from datetime import datetime, timezone
from typing import Literal
import uuid

from pydantic import BaseModel, ConfigDict, Field, field_validator


class ScanSubmissionRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    request_id: uuid.UUID = Field(alias="requestId")
    ean: str = Field(max_length=64)
    scanner_id: uuid.UUID | None = Field(default=None, alias="scannerId")
    target_scan_id: uuid.UUID | None = Field(default=None, alias="targetScanId")


class CountCorrectionSubmission(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    request_id: uuid.UUID = Field(alias="requestId")
    quantity: int = Field(strict=True, ge=1, le=2**63 - 1)
    company_name: str = Field(alias="companyName", min_length=1, max_length=200)
    article_number: str = Field(alias="articleNumber", min_length=1, max_length=160)
    ean: str = Field(min_length=1, max_length=64)


class ScanRecordResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: uuid.UUID
    request_id: uuid.UUID = Field(alias="requestId")
    session_id: uuid.UUID = Field(alias="sessionId")
    ean: str
    status: Literal[
        "matched", "not_found", "ambiguous", "quantity_set", "quantity_added", "quantity_zero", "quantity_no_item",
    ]
    scanned_at: datetime = Field(alias="scannedAt")
    quantity: int | None = None
    quantity_after_scan: int | None = Field(default=None, alias="quantityAfterScan")
    quantity_target_id: uuid.UUID | None = Field(default=None, alias="quantityTargetId")
    quantity_contribution: int | None = Field(default=None, alias="quantityContribution")
    company_name: str | None = Field(default=None, alias="companyName")
    article_number: str | None = Field(default=None, alias="articleNumber")
    description: str | None = None
    ean_at_scan: str | None = Field(default=None, alias="eanAtScan")
    netto_price: str | None = Field(default=None, alias="nettoPrice")
    discount_percent: str | None = Field(default=None, alias="discountPercent")
    unit_price: str | None = Field(default=None, alias="unitPrice")

    @field_validator("scanned_at", mode="before")
    @classmethod
    def ensure_timezone(cls, value: datetime) -> datetime:
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)


class ItemSummaryResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    company_name: str = Field(alias="companyName")
    article_number: str = Field(alias="articleNumber")
    description: str
    ean: str
    count: int
    unit_price: str = Field(alias="unitPrice")
    summed_price: str = Field(alias="summedPrice")
    latest_scan_at: datetime | None = Field(alias="latestScanAt")
    imported_count: int = Field(default=0, alias="importedCount")

    @field_validator("latest_scan_at", mode="before")
    @classmethod
    def ensure_timezone(cls, value: datetime | None) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)


class ScanSubmissionResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    record: ScanRecordResponse
    item_summary: ItemSummaryResponse | None = Field(default=None, alias="itemSummary")
