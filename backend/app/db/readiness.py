"""Database readiness probes without leaking connection details."""

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.db.engine import get_engine


def database_is_ready() -> bool:
    try:
        with get_engine().connect() as connection:
            connection.execute(text("SELECT 1"))
        return True
    except (SQLAlchemyError, OSError):
        return False
