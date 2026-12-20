"""Private session CSV download endpoint."""

import uuid

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.core.auth import require_authenticated_operator
from app.db.engine import get_db
from app.services.session_export import export_session_csv

router = APIRouter(dependencies=[Depends(require_authenticated_operator)])


@router.get("/sessions/{session_id}/export.csv")
def download_session_csv(session_id: uuid.UUID, db: Session = Depends(get_db)):
    content = export_session_csv(db, session_id)
    return Response(
        content=content,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="session-{session_id}.csv"'},
    )
