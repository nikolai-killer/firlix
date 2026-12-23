from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.core.auth import require_authenticated_operator, require_csrf
from app.db.engine import get_db
from app.schemas.sessions import CreateSessionRequest, SessionResponse
from app.services.session_import import MAX_SESSION_CSV_BYTES, import_session_csv
from app.services.sessions import (
    create_inventory_session,
    delete_inventory_session,
    get_inventory_session,
    list_inventory_sessions,
)

router = APIRouter(prefix="/sessions", tags=["sessions"])


@router.get(
    "",
    response_model=list[SessionResponse],
    dependencies=[Depends(require_authenticated_operator)],
)
def list_sessions(db: Session = Depends(get_db)) -> list[SessionResponse]:
    return list_inventory_sessions(db)


@router.post(
    "",
    response_model=SessionResponse,
    status_code=201,
    dependencies=[Depends(require_csrf)],
)
def create_session(
    payload: CreateSessionRequest,
    db: Session = Depends(get_db),
) -> SessionResponse:
    return create_inventory_session(db, payload.name)


@router.post(
    "/import",
    response_model=SessionResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_csrf)],
)
def import_session(
    name: str = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
) -> SessionResponse:
    return import_session_csv(db, name, file.file.read(MAX_SESSION_CSV_BYTES + 1))


@router.get(
    "/{session_id}",
    response_model=SessionResponse,
    dependencies=[Depends(require_authenticated_operator)],
)
def read_session(session_id: UUID, db: Session = Depends(get_db)) -> SessionResponse:
    return get_inventory_session(db, session_id)


@router.delete(
    "/{session_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_csrf)],
)
def delete_session(session_id: UUID, db: Session = Depends(get_db)) -> Response:
    delete_inventory_session(db, session_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
