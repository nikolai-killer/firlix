"""Derived, session-scoped summaries of scan snapshots and starting counts."""

from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import AppError
from app.core.localization import translate
from app.models import ImportedStartingCount, InventorySession, ScanRecord

_CENT = Decimal("0.01")
VARIABLE_UNIT_PRICE = "Varies"
# Recorded Supplier name, article number and EAN; not a stored identifier.
type ItemKey = tuple[str, str, str]


def format_money(value: Decimal) -> str:
    return str(value.quantize(_CENT, rounding=ROUND_HALF_UP))


@dataclass(frozen=True)
class ItemSummary:
    company_name: str
    article_number: str
    description: str
    ean: str
    count: int
    unit_price: str
    summed_price: str
    latest_scan_at: datetime | None
    imported_count: int = 0

    @property
    def item_key(self) -> ItemKey:
        return self.company_name, self.article_number, self.ean


def matched_item_key(scan: ScanRecord) -> ItemKey:
    company_name, article_number, ean = scan.company_name_at_scan, scan.article_number_at_scan, scan.ean_at_scan
    assert company_name is not None and article_number is not None and ean is not None
    return company_name, article_number, ean


def get_item_summaries(db: Session, session_id: uuid.UUID) -> list[ItemSummary]:
    """Aggregate imported starting counts and matched scans using their frozen values."""

    if db.get(InventorySession, session_id) is None:
        raise AppError(404, "not_found", translate("session_summaries.session_not_found"))

    matched_scans = db.scalars(
        select(ScanRecord)
        .where(ScanRecord.session_id == session_id, ScanRecord.status == "matched")
        .options(selectinload(ScanRecord.quantity_scans))
        .order_by(ScanRecord.scanned_at.desc(), ScanRecord.id.desc())
    ).all()
    groups: dict[ItemKey, list[ScanRecord]] = defaultdict(list)
    for scan in matched_scans:
        groups[matched_item_key(scan)].append(scan)

    starting_counts = {
        (row.company_name, row.article_number, row.ean): row for row in db.scalars(
            select(ImportedStartingCount).where(ImportedStartingCount.session_id == session_id)
        )
    }
    summaries = [
        _summarize_item(item, groups.get(item, []), starting_counts.get(item))
        for item in groups.keys() | starting_counts.keys()
    ]
    return sorted(summaries, key=lambda summary: (summary.description.casefold(), summary.description, summary.item_key))


def _summarize_item(
    item: ItemKey, scans: list[ScanRecord], starting: ImportedStartingCount | None,
) -> ItemSummary:
    prices = {scan.unit_price_at_scan for scan in scans}
    contributions = [(scan, scan.counted_units) for scan in scans]
    summed_price = sum((scan.unit_price_at_scan * units for scan, units in contributions), start=Decimal("0.00"))
    if starting is not None:
        prices.add(None if starting.unit_price_cents is None else Decimal(starting.unit_price_cents) * _CENT)
        summed_price += Decimal(starting.total_price_cents) * _CENT
    unit_price = VARIABLE_UNIT_PRICE
    if len(prices) == 1 and None not in prices:
        unit_price = format_money(next(iter(prices)))

    latest = scans[0] if scans else None
    if latest is not None:
        description = latest.description_at_scan or ""
    else:
        assert starting is not None
        description = starting.description

    imported_count = starting.quantity if starting is not None else 0
    company_name, article_number, ean = item
    return ItemSummary(
        company_name=company_name,
        article_number=article_number,
        description=description,
        ean=ean,
        count=sum(units for _, units in contributions) + imported_count,
        unit_price=unit_price,
        summed_price=format_money(summed_price),
        latest_scan_at=latest.scanned_at if latest is not None else None,
        imported_count=imported_count,
    )
