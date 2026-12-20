"""SQLAlchemy engine and request-scoped session lifecycle."""

from collections.abc import Generator
from functools import lru_cache

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings


@lru_cache(maxsize=1)
def get_engine():
    settings = get_settings()
    return create_engine(
        settings.database_url,
        pool_pre_ping=True,
        pool_recycle=300,
        future=True,
    )


@lru_cache(maxsize=1)
def get_session_factory() -> sessionmaker[Session]:
    return sessionmaker(bind=get_engine(), autoflush=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    """Yield an operation session and leave transaction ownership to its caller."""
    session = get_session_factory()()
    try:
        yield session
    finally:
        session.close()


def get_auth_db() -> Generator[Session, None, None]:
    """Yield a separate session for authentication-only database lookups."""
    session = get_session_factory()()
    try:
        yield session
    finally:
        session.close()


def transaction(session: Session):
    """Context manager for an atomic service operation using a given session."""
    return session.begin()


def dispose_engine() -> None:
    """Dispose pooled connections during application shutdown or tests."""
    if get_engine.cache_info().currsize:
        get_engine().dispose()
        get_engine.cache_clear()
        get_session_factory.cache_clear()
