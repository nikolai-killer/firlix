"""Private alphabetically ordered session item summaries."""

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.auth import require_authenticated_operator
from app.db.engine import get_db
from app.schemas.scans import ItemSummaryResponse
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
