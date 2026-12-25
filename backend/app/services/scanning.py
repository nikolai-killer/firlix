"""Atomic item lookups, quantity scans, scan undo, and count corrections."""

from dataclasses import dataclass
from datetime import UTC, datetime
from decimal import Decimal, ROUND_HALF_UP
import uuid

from sqlalchemy import Select, select, tuple_
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, selectinload

from app.core.errors import AppError
from app.core.localization import translate
from app.models import CatalogItem, Company, CountCorrectionRequest, InventorySession, RemovedScanRequest, ScanRecord
from app.services.session_summaries import ItemKey, ItemSummary, get_item_summaries, matched_item_key

_CENT = Decimal("0.01")
QUANTITY_BARCODE_LIMIT = 5000
_ITEM_LOOKUP_STATUSES = ("matched", "not_found", "ambiguous")


@dataclass(frozen=True)
class ScanResult:
    record: ScanRecord
    item_summary: ItemSummary | None


def decode_quantity_barcode(ean: str) -> int | None:
    if not ean.isascii() or not ean.isdecimal():
        return None
    value = int(ean)
    return value // 10 if value <= QUANTITY_BARCODE_LIMIT else None


def process_scan(
    db: Session,
    *,
    session_id: uuid.UUID,
    request_id: uuid.UUID,
    ean: str,
    scanner_id: uuid.UUID | None = None,
    target_scan_id: uuid.UUID | None = None,
) -> ScanResult | None:
    """Record one non-empty attempt, unless the request has already been processed."""

    normalized_ean = ean.strip()
    if not normalized_ean:
        return None

    try:
        with db.begin():
            inventory_session = _locked_inventory_session(db, session_id)
            if inventory_session is None:
                raise AppError(404, "not_found", translate("scanning.session_not_found"))

            existing = _previous_scan_request(db, request_id)
            if existing is not None:
                return _reuse_existing(db, existing, session_id, normalized_ean)

            scanned_at = datetime.now(UTC)
            scan = ScanRecord(
                session_id=session_id,
                client_request_id=request_id,
                scanner_id=scanner_id,
                scanned_ean=normalized_ean,
                scanned_at=scanned_at,
            )
            quantity = decode_quantity_barcode(normalized_ean)
            if quantity is None:
                _lookup_item(db, scan)
            else:
                _apply_quantity(db, scan, quantity, target_scan_id)

            inventory_session.updated_at = scanned_at
            db.add(scan)
            db.flush()
            result = ScanResult(scan, _summary_for(db, session_id, scan))
        return result
    except AppError:
        raise
    except SQLAlchemyError as error:
        db.rollback()
        try:
            existing = _previous_scan_request(db, request_id)
            if existing is not None:
                return _reuse_existing(db, existing, session_id, normalized_ean)
        except AppError:
            raise
        except SQLAlchemyError:
            db.rollback()
        raise AppError(
            503,
            "service_unavailable",
            translate("scanning.database_unavailable"),
        ) from error


def _lookup_item(db: Session, scan: ScanRecord) -> None:
    matches = db.execute(
        select(CatalogItem, Company)
        .join(Company, CatalogItem.company_id == Company.id)
        .where(CatalogItem.ean == scan.scanned_ean)
    ).all()
    if not matches:
        scan.status = "not_found"
        return

    best_priority = min(company.priority for _, company in matches)
    best_matches = [(item, company) for item, company in matches if company.priority == best_priority]
    if len(best_matches) != 1:
        scan.status = "ambiguous"
        return

    item, company = best_matches[0]
    multiplier = Decimal("1") - company.discount_percent / Decimal("100")
    scan.status = "matched"
    scan.units = 1
    scan.company_name_at_scan = company.name
    scan.article_number_at_scan = item.article_number
    scan.description_at_scan = item.description
    scan.ean_at_scan = item.ean
    scan.netto_price_at_scan = item.netto_price
    scan.discount_percent_at_scan = company.discount_percent
    scan.unit_price_at_scan = (item.netto_price * multiplier).quantize(_CENT, rounding=ROUND_HALF_UP)


def _apply_quantity(db: Session, scan: ScanRecord, quantity: int, target_scan_id: uuid.UUID | None) -> None:
    if quantity == 0:
        scan.status = "quantity_zero"
        return

    scan.status = "quantity_no_item"
    if scan.scanner_id is None or target_scan_id is None:
        return

    # Require both the explicit target and the latest item lookup in this view.
    # A target deleted elsewhere must not silently fall back to an older item.
    target = db.scalar(
        _ordered_scans(scan.session_id)
        .where(ScanRecord.scanner_id == scan.scanner_id, ScanRecord.status.in_(_ITEM_LOOKUP_STATUSES))
        .options(selectinload(ScanRecord.quantity_scans))
        .limit(1)
        .with_for_update()
    )
    if target is None or target.id != target_scan_id or target.status != "matched":
        return

    first = not target.quantity_scans
    scan.status = "quantity_set" if first else "quantity_added"
    scan.quantity_target_id = target.id
    scan.units = quantity - 1 if first else quantity
    scan.quantity_after_scan = target.counted_units + scan.units
    db.expire(target, ["quantity_scans"])


def undo_scan(
    db: Session,
    *,
    session_id: uuid.UUID,
    scan_id: uuid.UUID,
) -> None:
    """Delete the latest scan attempt only if it is the confirmed target."""

    try:
        with db.begin():
            inventory_session = _locked_inventory_session(db, session_id)
            if inventory_session is None:
                raise AppError(404, "not_found", translate("scanning.session_not_found"))

            latest = db.scalar(_ordered_scans(session_id).limit(1).with_for_update())
            if latest is None or latest.id != scan_id:
                raise AppError(409, "scan_undo_stale", translate("scanning.scan_undo_stale"))

            if latest.quantity_target is not None:
                db.expire(latest.quantity_target, ["quantity_scans"])
            _remove_scan(db, latest)
            inventory_session.updated_at = datetime.now(UTC)
    except SQLAlchemyError as error:
        db.rollback()
        raise AppError(
            503,
            "service_unavailable",
            translate("scanning.undo_unavailable"),
        ) from error


def correct_item_count(
    db: Session,
    *,
    session_id: uuid.UUID,
    item: ItemKey,
    request_id: uuid.UUID,
    quantity: int,
) -> None:
    """Remove exactly the requested number of scanned units for one item, once."""

    try:
        with db.begin():
            inventory_session = _locked_inventory_session(db, session_id)
            if inventory_session is None:
                raise AppError(404, "not_found", translate("scanning.session_not_found"))

            existing = db.get(CountCorrectionRequest, (session_id, request_id))
            if existing is not None:
                if (existing.company_name, existing.article_number, existing.ean) != item or existing.quantity != quantity:
                    raise AppError(
                        409,
                        "count_correction_request_conflict",
                        translate("scanning.count_correction_request_conflict"),
                    )
                return

            scans = db.scalars(
                _ordered_scans(session_id)
                .where(
                    ScanRecord.status == "matched",
                    tuple_(ScanRecord.company_name_at_scan, ScanRecord.article_number_at_scan, ScanRecord.ean_at_scan) == item,
                )
                .options(selectinload(ScanRecord.quantity_scans))
                .limit(quantity)
                .with_for_update()
            ).all()
            remaining = quantity
            for scan in scans:
                units = scan.counted_units
                if remaining >= units:
                    remaining -= units
                    for child in scan.quantity_scans:
                        _remember_removed_scan(db, child)
                    _remove_scan(db, scan)  # The foreign key also deletes its quantity scans.
                else:
                    # Keep the attempt and its original feedback; only consume units.
                    for child in scan.quantity_scans:
                        removed = min(remaining, child.units)
                        child.units -= removed
                        remaining -= removed
                        if not remaining:
                            break
                if not remaining:
                    break
            if remaining:
                raise AppError(409, "count_correction_stale", translate("scanning.count_correction_stale"))

            company_name, article_number, ean = item
            db.add(CountCorrectionRequest(
                session_id=session_id,
                request_id=request_id,
                company_name=company_name,
                article_number=article_number,
                ean=ean,
                quantity=quantity,
            ))
            inventory_session.updated_at = datetime.now(UTC)
    except SQLAlchemyError as error:
        db.rollback()
        raise AppError(
            503,
            "service_unavailable",
            translate("scanning.count_correction_unavailable"),
        ) from error


def _remember_removed_scan(db: Session, scan: ScanRecord) -> None:
    db.add(RemovedScanRequest(
        request_id=scan.client_request_id, session_id=scan.session_id, scanned_ean=scan.scanned_ean,
    ))


def _remove_scan(db: Session, scan: ScanRecord) -> None:
    _remember_removed_scan(db, scan)
    db.delete(scan)


def get_scan_records(db: Session, session_id: uuid.UUID) -> list[ScanRecord]:
    """Return one session's activity newest first with deterministic ties."""

    if db.get(InventorySession, session_id) is None:
        raise AppError(404, "not_found", translate("scanning.session_not_found"))
    return list(db.scalars(_ordered_scans(session_id).options(selectinload(ScanRecord.quantity_target))).all())


def _locked_inventory_session(db: Session, session_id: uuid.UUID) -> InventorySession | None:
    # Serialize submissions, undos, and corrections within a session until commit.
    return db.get(InventorySession, session_id, with_for_update=True)


def _ordered_scans(session_id: uuid.UUID) -> Select[tuple[ScanRecord]]:
    return (
        select(ScanRecord)
        .where(ScanRecord.session_id == session_id)
        .order_by(ScanRecord.scanned_at.desc(), ScanRecord.id.desc())
    )


def _previous_scan_request(db: Session, request_id: uuid.UUID) -> ScanRecord | RemovedScanRequest | None:
    existing = db.scalar(select(ScanRecord).where(ScanRecord.client_request_id == request_id))
    return existing if existing is not None else db.get(RemovedScanRequest, request_id)


def _reuse_existing(
    db: Session,
    existing: ScanRecord | RemovedScanRequest,
    session_id: uuid.UUID,
    normalized_ean: str,
) -> ScanResult | None:
    if existing.session_id != session_id or existing.scanned_ean != normalized_ean:
        raise AppError(
            409,
            "request_id_conflict",
            translate("scanning.request_id_conflict"),
        )
    if isinstance(existing, RemovedScanRequest):
        return None
    return ScanResult(existing, _summary_for(db, session_id, existing))


def _summary_for(
    db: Session, session_id: uuid.UUID, scan: ScanRecord
) -> ItemSummary | None:
    item_scan = scan.quantity_target if scan.quantity_target_id is not None else scan
    if item_scan is None or item_scan.status != "matched":
        return None
    item = matched_item_key(item_scan)
    return next(
        (summary for summary in get_item_summaries(db, session_id) if summary.item_key == item),
        None,
    )
