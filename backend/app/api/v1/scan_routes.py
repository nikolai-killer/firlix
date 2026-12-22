"""Private scan submission, undo, and recent-activity endpoints."""

from decimal import Decimal
import uuid

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.core.auth import require_authenticated_operator, require_csrf
from app.db.engine import get_db
from app.models import ScanRecord
from app.schemas.scans import ScanRecordResponse, ScanSubmissionRequest, ScanSubmissionResponse
from app.services.scanning import get_scan_records, process_scan, undo_scan
from app.services.session_summaries import ItemSummary, format_money

router = APIRouter(dependencies=[Depends(require_authenticated_operator)])


def _record_response(record: ScanRecord) -> ScanRecordResponse:
    return ScanRecordResponse(
        id=record.id,
        request_id=record.client_request_id,
        session_id=record.session_id,
        ean=record.scanned_ean,
        status=record.status,
        scanned_at=record.scanned_at,
        company_name=record.company_name_at_scan,
        article_number=record.article_number_at_scan,
        description=record.description_at_scan,
        ean_at_scan=record.ean_at_scan,
        netto_price=_optional_money(record.netto_price_at_scan),
        discount_percent=_optional_money(record.discount_percent_at_scan),
        unit_price=_optional_money(record.unit_price_at_scan),
    )


def _optional_money(value: Decimal | None) -> str | None:
    return format_money(value) if value is not None else None


def _summary_response(summary: ItemSummary):
    return {
        "catalog_item_id": summary.catalog_item_id,
        "company_name": summary.company_name,
        "article_number": summary.article_number,
        "description": summary.description,
        "ean": summary.ean,
        "count": summary.count,
        "unit_price": summary.unit_price,
        "summed_price": summary.summed_price,
        "latest_scan_at": summary.latest_scan_at,
    }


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
    )
    if result is None:
        return Response(status_code=204)
    return ScanSubmissionResponse(
        record=_record_response(result.record),
        item_summary=(
            _summary_response(result.item_summary) if result.item_summary is not None else None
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
