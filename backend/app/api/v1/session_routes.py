from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.auth import require_authenticated_operator, require_csrf
from app.db.engine import get_db
from app.schemas.sessions import CreateSessionRequest, SessionResponse
from app.services.sessions import create_inventory_session, get_inventory_session, list_inventory_sessions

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


@router.get(
    "/{session_id}",
    response_model=SessionResponse,
    dependencies=[Depends(require_authenticated_operator)],
)
def read_session(session_id: UUID, db: Session = Depends(get_db)) -> SessionResponse:
    return get_inventory_session(db, session_id)
