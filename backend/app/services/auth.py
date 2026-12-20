"""Operator credential verification and server-side login-session lifecycle."""

from collections import OrderedDict
from datetime import UTC, datetime, timedelta
import hashlib
from uuid import UUID
import secrets
import threading
import time

from pwdlib import PasswordHash
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.errors import AppError
from app.models import LoginSession

_RATE_WINDOW_SECONDS = 60.0
_MAX_RATE_LIMIT_CLIENTS = 4096
_rate_limit_lock = threading.Lock()
_attempts_by_client: OrderedDict[str, tuple[float, int]] = OrderedDict()
_password_hasher = PasswordHash.recommended()


def _prune_expired_rate_limits(now: float) -> None:
    expired = [
        address
        for address, (window_started, _) in _attempts_by_client.items()
        if now - window_started >= _RATE_WINDOW_SECONDS
    ]
    for address in expired:
        _attempts_by_client.pop(address, None)


def _register_login_attempt(client_address: str, limit: int) -> None:
    """Reserve an attempt before password hashing to enforce limits under concurrency."""
    now = time.monotonic()
    with _rate_limit_lock:
        _prune_expired_rate_limits(now)
        current = _attempts_by_client.get(client_address)
        if current is None:
            window_started, attempts = now, 0
        else:
            window_started, attempts = current
        if attempts >= limit:
            _attempts_by_client.move_to_end(client_address)
            raise AppError(429, "rate_limited", "Too many login attempts. Try again later.")
        _attempts_by_client[client_address] = (window_started, attempts + 1)
        _attempts_by_client.move_to_end(client_address)
        while len(_attempts_by_client) > _MAX_RATE_LIMIT_CLIENTS:
            _attempts_by_client.popitem(last=False)


def _clear_client_attempts(client_address: str) -> None:
    with _rate_limit_lock:
        _attempts_by_client.pop(client_address, None)


def authenticate_operator(
    db: Session,
    settings: Settings,
    *,
    username: str,
    password: str,
    client_address: str,
) -> tuple[LoginSession, str]:
    """Verify the sole configured operator and persist a hashed opaque token."""
    _register_login_attempt(client_address, settings.login_rate_limit)
    encoded_password_hash = settings.operator_password_hash.get_secret_value()
    try:
        password_is_valid = _password_hasher.verify(password, encoded_password_hash)
    except Exception:
        # Invalid or unsupported stored hashes must never authenticate.
        password_is_valid = False

    username_is_valid = secrets.compare_digest(
        username.encode("utf-8"), settings.operator_username.encode("utf-8")
    )
    if not (username_is_valid and password_is_valid):
        raise AppError(401, "unauthorized", "Invalid username or password.")

    _clear_client_attempts(client_address)
    bearer_token = secrets.token_urlsafe(32)
    now = datetime.now(UTC)
    login_session = LoginSession(
        token_hash=hashlib.sha256(bearer_token.encode("utf-8")).hexdigest(),
        issued_at=now,
        expires_at=now + timedelta(hours=settings.session_ttl_hours),
    )
    db.add(login_session)
    db.commit()
    db.refresh(login_session)
    return login_session, bearer_token


def revoke_login_session(db: Session, login_session_id: UUID) -> None:
    login_session = db.get(LoginSession, login_session_id)
    if login_session is not None and login_session.revoked_at is None:
        login_session.revoked_at = datetime.now(UTC)
        db.commit()
