"""Derived, session-scoped summaries from immutable scan snapshots."""

from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.models import InventorySession, ScanRecord

_CENT = Decimal("0.01")


def format_money(value: Decimal) -> str:
    return str(value.quantize(_CENT, rounding=ROUND_HALF_UP))


@dataclass(frozen=True)
class ItemSummary:
    catalog_item_id: uuid.UUID
    company_name: str
    article_number: str
    description: str
    ean: str
    count: int
    unit_price: str
    summed_price: str
    latest_scan_at: datetime


def get_item_summaries(db: Session, session_id: uuid.UUID) -> list[ItemSummary]:
    """Aggregate matched events for one session using scan-time prices/names."""

    if db.get(InventorySession, session_id) is None:
        raise AppError(404, "not_found", "The inventory session was not found.")

    matched_scans = db.scalars(
        select(ScanRecord)
        .where(
            ScanRecord.session_id == session_id,
            ScanRecord.status == "matched",
            ScanRecord.catalog_item_id.is_not(None),
        )
        .order_by(ScanRecord.scanned_at.desc(), ScanRecord.id.desc())
    ).all()

    groups: dict[uuid.UUID, list[ScanRecord]] = defaultdict(list)
    for scan in matched_scans:
        # Catalog item identity, rather than mutable display text, defines a row.
        groups[scan.catalog_item_id].append(scan)

    summaries: list[ItemSummary] = []
    for catalog_item_id, scans in groups.items():
        latest = scans[0]
        prices = {scan.unit_price_at_scan for scan in scans}
        summed_price = sum(
            (scan.unit_price_at_scan for scan in scans), start=Decimal("0.00")
        )
        summaries.append(
            ItemSummary(
                catalog_item_id=catalog_item_id,
                company_name=latest.company_name_at_scan or "",
                article_number=latest.article_number_at_scan or "",
                description=latest.description_at_scan or "",
                ean=latest.ean_at_scan or "",
                count=len(scans),
                unit_price=format_money(next(iter(prices))) if len(prices) == 1 else "Varies",
                summed_price=format_money(summed_price),
                latest_scan_at=latest.scanned_at,
            )
        )

    return sorted(
        summaries,
        key=lambda summary: (summary.description.casefold(), summary.description, str(summary.catalog_item_id)),
    )
