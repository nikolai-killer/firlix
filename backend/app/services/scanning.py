"""Atomic scan resolution, scan undo, and count corrections."""

from dataclasses import dataclass
from datetime import UTC, datetime
from decimal import Decimal, ROUND_HALF_UP
import uuid

from sqlalchemy import Select, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.localization import translate
from app.models import CatalogItem, Company, CountCorrectionRequest, InventorySession, RemovedScanRequest, ScanRecord
from app.services.session_summaries import ItemSummary, get_item_summaries

_CENT = Decimal("0.01")


@dataclass(frozen=True)
class ScanResult:
    record: ScanRecord
    item_summary: ItemSummary | None


def process_scan(
    db: Session,
    *,
    session_id: uuid.UUID,
    request_id: uuid.UUID,
    ean: str,
) -> ScanResult | None:
    """Resolve and persist one non-empty scanner attempt in a single transaction.

    Blank input and retries of corrected scans return ``None`` without creating
    an attempt. Database errors are converted to a safe 503 only after rollback.
    """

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

            matches = db.execute(
                select(CatalogItem, Company)
                .join(Company, CatalogItem.company_id == Company.id)
                .where(
                    CatalogItem.ean == normalized_ean,
                )
            ).all()

            matched_item: CatalogItem | None = None
            matched_company: Company | None = None
            status = "not_found"
            if matches:
                best_priority = min(company.priority for _, company in matches)
                best_matches = [
                    (item, company)
                    for item, company in matches
                    if company.priority == best_priority
                ]
                if len(best_matches) == 1:
                    matched_item, matched_company = best_matches[0]
                    status = "matched"
                else:
                    status = "ambiguous"

            scanned_at = datetime.now(UTC)
            inventory_session.updated_at = scanned_at
            scan = ScanRecord(
                session_id=session_id,
                client_request_id=request_id,
                scanned_ean=normalized_ean,
                scanned_at=scanned_at,
                status=status,
            )
            if matched_item is not None and matched_company is not None:
                multiplier = Decimal("1") - matched_company.discount_percent / Decimal("100")
                unit_price = (matched_item.netto_price * multiplier).quantize(
                    _CENT, rounding=ROUND_HALF_UP
                )
                scan.catalog_item_id = matched_item.id
                scan.company_name_at_scan = matched_company.name
                scan.article_number_at_scan = matched_item.article_number
                scan.description_at_scan = matched_item.description
                scan.ean_at_scan = matched_item.ean
                scan.netto_price_at_scan = matched_item.netto_price
                scan.discount_percent_at_scan = matched_company.discount_percent
                scan.unit_price_at_scan = unit_price

            db.add(scan)
            db.flush()
            item_summary = _summary_for(db, session_id, scan)
            result = ScanResult(scan, item_summary)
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

            db.delete(latest)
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
    catalog_item_id: uuid.UUID,
    request_id: uuid.UUID,
    quantity: int,
) -> None:
    """Remove exactly the requested number of newest matches for one item, once."""

    try:
        with db.begin():
            inventory_session = _locked_inventory_session(db, session_id)
            if inventory_session is None:
                raise AppError(404, "not_found", translate("scanning.session_not_found"))

            existing = db.get(CountCorrectionRequest, (session_id, request_id))
            if existing is not None:
                if existing.catalog_item_id != catalog_item_id or existing.quantity != quantity:
                    raise AppError(
                        409,
                        "count_correction_request_conflict",
                        translate("scanning.count_correction_request_conflict"),
                    )
                return

            scans = db.scalars(
                _ordered_scans(session_id)
                .where(ScanRecord.catalog_item_id == catalog_item_id, ScanRecord.status == "matched")
                .limit(quantity)
                .with_for_update()
            ).all()
            if len(scans) < quantity:
                raise AppError(409, "count_correction_stale", translate("scanning.count_correction_stale"))

            db.add(CountCorrectionRequest(
                session_id=session_id,
                request_id=request_id,
                catalog_item_id=catalog_item_id,
                quantity=quantity,
            ))
            for scan in scans:
                db.add(RemovedScanRequest(
                    request_id=scan.client_request_id, session_id=session_id, scanned_ean=scan.scanned_ean,
                ))
                db.delete(scan)
            inventory_session.updated_at = datetime.now(UTC)
    except SQLAlchemyError as error:
        db.rollback()
        raise AppError(
            503, "service_unavailable", translate("scanning.count_correction_unavailable"),
        ) from error


def get_scan_records(db: Session, session_id: uuid.UUID) -> list[ScanRecord]:
    """Return one session's activity newest first with deterministic ties."""

    if db.get(InventorySession, session_id) is None:
        raise AppError(404, "not_found", translate("scanning.session_not_found"))
    return list(db.scalars(_ordered_scans(session_id)).all())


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
        return None  # A corrected scan must not be restored by a retry.
    return ScanResult(existing, _summary_for(db, session_id, existing))


def _summary_for(
    db: Session, session_id: uuid.UUID, scan: ScanRecord
) -> ItemSummary | None:
    if scan.status != "matched" or scan.catalog_item_id is None:
        return None
    return next(
        (
            summary
            for summary in get_item_summaries(db, session_id)
            if summary.catalog_item_id == scan.catalog_item_id
        ),
        None,
    )
