"""Cookie authentication, CSRF validation, and local password-hash utility."""

import argparse
import getpass
import hashlib
import hmac
import sys
from datetime import UTC, datetime

from fastapi import Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.errors import AppError
from app.db.engine import get_auth_db
from app.models import LoginSession

SESSION_COOKIE_NAME = "firlix_session"
CSRF_HEADER_NAME = "X-CSRF-Token"


def settings_for_request(request: Request) -> Settings:
    """Use the settings object that configured this app, including test apps."""
    app_settings = getattr(request.app.state, "settings", None)
    if isinstance(app_settings, Settings):
        return app_settings

    # create_app stores its settings with the configured boundary middleware.
    # Reading it here keeps dependencies aligned with app factories that accept
    # an explicit Settings object without introducing a global mutable setting.
    for middleware in request.app.user_middleware:
        middleware_settings = middleware.kwargs.get("settings")
        if isinstance(middleware_settings, Settings):
            return middleware_settings
    return get_settings()


def csrf_token_for_session(login_session: LoginSession, settings: Settings) -> str:
    message = f"{login_session.id}:{login_session.token_hash}".encode("utf-8")
    key = settings.session_signing_key.get_secret_value().encode("utf-8")
    return hmac.new(key, message, hashlib.sha256).hexdigest()


def _utc_datetime(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def find_authenticated_session(db: Session, token: str | None) -> LoginSession | None:
    if not token:
        return None
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    login_session = db.scalar(select(LoginSession).where(LoginSession.token_hash == token_hash))
    if login_session is None or login_session.revoked_at is not None:
        return None
    if _utc_datetime(login_session.expires_at) <= datetime.now(UTC):
        return None
    return login_session


def require_authenticated_operator(
    request: Request,
    db: Session = Depends(get_auth_db),
) -> LoginSession:
    """Require a valid, unexpired server-side login session cookie."""
    login_session = find_authenticated_session(db, request.cookies.get(SESSION_COOKIE_NAME))
    if login_session is None:
        raise AppError(401, "unauthorized", "Authentication is required.")
    return login_session


def require_csrf(
    request: Request,
    login_session: LoginSession = Depends(require_authenticated_operator),
) -> None:
    """Validate the exact frontend origin and HMAC token on cookie-authenticated writes."""
    if request.method.upper() in {"GET", "HEAD", "OPTIONS", "TRACE"}:
        return

    settings = settings_for_request(request)
    expected_origin = settings.public_frontend_url.rstrip("/")
    if request.headers.get("origin") != expected_origin:
        raise AppError(403, "origin_forbidden", "The request origin is not allowed.")

    supplied_token = request.headers.get(CSRF_HEADER_NAME, "")
    expected_token = csrf_token_for_session(login_session, settings)
    if not supplied_token.isascii() or not hmac.compare_digest(supplied_token, expected_token):
        raise AppError(403, "csrf_invalid", "A valid CSRF token is required.")


def main(argv: list[str] | None = None) -> int:
    """Interactively generate an Argon2id hash without displaying the password."""
    parser = argparse.ArgumentParser(prog="python -m app.core.auth")
    subparsers = parser.add_subparsers(dest="command", required=True)
    subparsers.add_parser("hash-password", help="interactively print an Argon2id password hash")
    arguments = parser.parse_args(argv)

    if arguments.command == "hash-password":
        from pwdlib import PasswordHash

        password = getpass.getpass("Password: ")
        confirmation = getpass.getpass("Confirm password: ")
        if not password:
            print("Password must not be empty.", file=sys.stderr)
            return 2
        if not hmac.compare_digest(password, confirmation):
            print("Passwords do not match.", file=sys.stderr)
            return 2
        encoded_hash = PasswordHash.recommended().hash(password)
        if not encoded_hash.startswith("$argon2id$"):
            print("The configured password hasher did not produce Argon2id.", file=sys.stderr)
            return 1
        print(encoded_hash)
        return 0

    return 2


if __name__ == "__main__":
    raise SystemExit(main())
