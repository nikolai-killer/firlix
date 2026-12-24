"""Shared isolated API/database fixtures for focused backend tests."""

import os

# Configure a valid test-only app before importing the module-level ASGI app.
os.environ.setdefault("DATABASE_URL", "sqlite+pysqlite://")
os.environ.setdefault("OPERATOR_USERNAME", "operator")
os.environ.setdefault("OPERATOR_PASSWORD_HASH", "$argon2id$v=19$m=65536,t=3,p=4$c29tZXNhbHQ$N3maV1chAqgPq9za7M6VfB6aUqaT3hEvp4Ew9dnb56I")
os.environ.setdefault("SESSION_SIGNING_KEY", "test-only-signing-key-32-bytes-long")
os.environ.setdefault("PUBLIC_FRONTEND_URL", "http://localhost:8080")
os.environ.setdefault("PUBLIC_API_URL", "http://localhost:8000")
os.environ.setdefault("ENVIRONMENT", "test")
os.environ.setdefault("TRUSTED_PROXY_CIDRS", "")

from collections.abc import Generator
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from pwdlib import PasswordHash
from sqlalchemy import Engine, create_engine, event
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import Settings
from app.db.engine import get_auth_db, get_db
from app.main import create_app
from app.models import Base
from app.services.auth import _clear_client_attempts


@pytest.fixture
def settings() -> Settings:
    password_hash = PasswordHash.recommended().hash("test-password")
    return Settings(
        database_url="sqlite+pysqlite://",
        operator_username="operator",
        operator_password_hash=password_hash,
        session_signing_key="test-only-signing-key-32-bytes-long",
        public_frontend_url="http://localhost:8080",
        public_api_url="http://localhost:8000",
        environment="test",
    )


@pytest.fixture
def test_engine() -> Generator[Engine, None, None]:
    engine = create_engine(
        "sqlite+pysqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    @event.listens_for(engine, "connect")
    def enable_foreign_keys(connection, _record):
        connection.execute("PRAGMA foreign_keys=ON")

    Base.metadata.create_all(engine)
    try:
        yield engine
    finally:
        Base.metadata.drop_all(engine)
        engine.dispose()


@pytest.fixture
def db_session(test_engine: Engine) -> Generator[Session, None, None]:
    factory = sessionmaker(bind=test_engine, autoflush=False, expire_on_commit=False)
    with factory() as session:
        yield session


@pytest.fixture(autouse=True)
def reset_auth_rate_limits() -> Generator[None, None, None]:
    _clear_client_attempts("testclient")
    try:
        yield
    finally:
        _clear_client_attempts("testclient")


@pytest.fixture
def client(settings: Settings, test_engine: Engine) -> Generator[TestClient, None, None]:
    application = create_app(settings)
    factory = sessionmaker(bind=test_engine, autoflush=False, expire_on_commit=False)

    def override_get_db() -> Generator[Session, None, None]:
        with factory() as session:
            yield session

    def override_get_auth_db() -> Generator[Session, None, None]:
        with factory() as session:
            yield session

    application.dependency_overrides[get_db] = override_get_db
    application.dependency_overrides[get_auth_db] = override_get_auth_db
    with TestClient(application, base_url=settings.public_api_url) as test_client:
        yield test_client
    application.dependency_overrides.clear()


@pytest.fixture
def browser_headers() -> dict[str, str]:
    return {"Origin": "http://localhost:8080"}


@pytest.fixture
def test_password() -> str:
    return "test-password"


@pytest.fixture
def money() -> type[Decimal]:
    return Decimal
