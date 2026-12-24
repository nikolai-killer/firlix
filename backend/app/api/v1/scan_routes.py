"""Private scan submission, undo, and recent-activity endpoints."""

from decimal import Decimal
import uuid

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.core.auth import require_authenticated_operator, require_csrf
from app.db.engine import get_db
from app.models import ScanRecord
from app.schemas.scans import ItemSummaryResponse, ScanRecordResponse, ScanSubmissionRequest, ScanSubmissionResponse
from app.services.scanning import decode_quantity_barcode, get_scan_records, process_scan, undo_scan
from app.services.session_summaries import format_money

router = APIRouter(dependencies=[Depends(require_authenticated_operator)])


def _record_response(record: ScanRecord) -> ScanRecordResponse:
    item_scan = record.quantity_target or record
    return ScanRecordResponse(
        id=record.id,
        request_id=record.client_request_id,
        session_id=record.session_id,
        ean=record.scanned_ean,
        status=record.status,
        scanned_at=record.scanned_at,
        quantity=decode_quantity_barcode(record.scanned_ean) if record.status.startswith("quantity_") else None,
        quantity_after_scan=record.quantity_after_scan,
        quantity_target_id=record.quantity_target_id,
        quantity_contribution=record.units if record.quantity_target_id is not None else None,
        company_name=item_scan.company_name_at_scan,
        article_number=item_scan.article_number_at_scan,
        description=item_scan.description_at_scan,
        ean_at_scan=item_scan.ean_at_scan,
        netto_price=_optional_money(item_scan.netto_price_at_scan),
        discount_percent=_optional_money(item_scan.discount_percent_at_scan),
        unit_price=_optional_money(item_scan.unit_price_at_scan),
    )


def _optional_money(value: Decimal | None) -> str | None:
    return format_money(value) if value is not None else None


@router.post(
    "/sessions/{session_id}/scans",
    response_model=ScanSubmissionResponse,
    response_model_exclude_none=True,
    dependencies=[Depends(require_csrf)],
)
def submit_scan(
    session_id: uuid.UUID,
    request: ScanSubmissionRequest,
    db: Session = Depends(get_db),
):
    result = process_scan(
        db,
        session_id=session_id,
        request_id=request.request_id,
        ean=request.ean,
        scanner_id=request.scanner_id,
        target_scan_id=request.target_scan_id,
    )
    if result is None:
        return Response(status_code=204)
    return ScanSubmissionResponse(
        record=_record_response(result.record),
        item_summary=(
            ItemSummaryResponse.model_validate(result.item_summary, from_attributes=True)
            if result.item_summary is not None else None
        ),
    )


@router.delete(
    "/sessions/{session_id}/scans/{scan_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_csrf)],
)
def undo_session_scan(session_id: uuid.UUID, scan_id: uuid.UUID, db: Session = Depends(get_db)) -> Response:
    undo_scan(db, session_id=session_id, scan_id=scan_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get(
    "/sessions/{session_id}/scans",
    response_model=list[ScanRecordResponse],
    response_model_exclude_none=True,
)
def list_session_scans(session_id: uuid.UUID, db: Session = Depends(get_db)):
    return [_record_response(record) for record in get_scan_records(db, session_id)]
