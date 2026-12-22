"""Private session item summaries and count corrections."""

import uuid

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.core.auth import require_authenticated_operator, require_csrf
from app.db.engine import get_db
from app.schemas.scans import CountCorrectionSubmission, ItemSummaryResponse
from app.services.scanning import correct_item_count
from app.services.session_summaries import get_item_summaries

router = APIRouter(dependencies=[Depends(require_authenticated_operator)])


@router.get(
    "/sessions/{session_id}/items",
    response_model=list[ItemSummaryResponse],
)
def list_session_items(session_id: uuid.UUID, db: Session = Depends(get_db)):
    return [
        ItemSummaryResponse.model_validate(summary, from_attributes=True)
        for summary in get_item_summaries(db, session_id)
    ]


@router.post(
    "/sessions/{session_id}/items/{catalog_item_id}/corrections",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_csrf)],
)
def submit_count_correction(
    session_id: uuid.UUID,
    catalog_item_id: uuid.UUID,
    request: CountCorrectionSubmission,
    db: Session = Depends(get_db),
) -> Response:
    correct_item_count(
        db,
        session_id=session_id,
        catalog_item_id=catalog_item_id,
        request_id=request.request_id,
        quantity=request.quantity,
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
