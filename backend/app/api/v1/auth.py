from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session

from app.core.auth import (
    SESSION_COOKIE_NAME,
    csrf_token_for_session,
    find_authenticated_session,
    require_authenticated_operator,
    require_csrf,
    settings_for_request,
)
from app.core.errors import AppError
from app.core.localization import translate
from app.db.engine import get_db
from app.models import LoginSession
from app.schemas.auth import (
    AuthenticatedSessionResponse,
    LoginRequest,
    LoginResponse,
    OperatorResponse,
    UnauthenticatedSessionResponse,
)
from app.services.auth import authenticate_operator, revoke_login_session

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=LoginResponse)
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> LoginResponse:
    settings = settings_for_request(request)
    if request.headers.get("origin") != settings.public_frontend_url.rstrip("/"):
        raise AppError(403, "origin_forbidden", translate("auth.origin_forbidden"))
    client_address = request.client.host if request.client is not None else "unknown"
    login_session, token = authenticate_operator(
        db,
        settings,
        username=payload.username,
        password=payload.password,
        client_address=client_address,
    )
    max_age = settings.session_ttl_hours * 60 * 60
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        max_age=max_age,
        path="/",
        secure=settings.environment == "production",
        httponly=True,
        samesite="lax",
    )
    return LoginResponse(
        authenticated=True,
        csrf_token=csrf_token_for_session(login_session, settings),
    )


@router.get(
    "/session",
    response_model=AuthenticatedSessionResponse | UnauthenticatedSessionResponse,
)
def read_authentication_session(
    request: Request,
    db: Session = Depends(get_db),
) -> AuthenticatedSessionResponse | UnauthenticatedSessionResponse:
    settings = settings_for_request(request)
    login_session = find_authenticated_session(db, request.cookies.get(SESSION_COOKIE_NAME))
    if login_session is None:
        return UnauthenticatedSessionResponse(authenticated=False)
    return AuthenticatedSessionResponse(
        authenticated=True,
        csrf_token=csrf_token_for_session(login_session, settings),
        operator=OperatorResponse(username=settings.operator_username),
    )


@router.post(
    "/logout",
    response_model=UnauthenticatedSessionResponse,
    dependencies=[Depends(require_csrf)],
)
def logout(
    response: Response,
    request: Request,
    login_session: LoginSession = Depends(require_authenticated_operator),
    db: Session = Depends(get_db),
) -> UnauthenticatedSessionResponse:
    settings = settings_for_request(request)
    revoke_login_session(db, login_session.id)
    response.delete_cookie(
        key=SESSION_COOKIE_NAME,
        path="/",
        secure=settings.environment == "production",
        httponly=True,
        samesite="lax",
    )
    return UnauthenticatedSessionResponse(authenticated=False)
