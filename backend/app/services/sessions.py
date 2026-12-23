"""Inventory-session persistence and persisted scan-count projections."""

from datetime import UTC, datetime
import uuid

from sqlalchemy import case, delete, func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.localization import translate
from app.models import InventorySession, ScanRecord
from app.schemas.sessions import SessionResponse


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def _session_response(
    inventory_session: InventorySession,
    *,
    total_scans: int,
    matched_scans: int,
) -> SessionResponse:
    return SessionResponse(
        id=inventory_session.id,
        name=inventory_session.name,
        created_at=_as_utc(inventory_session.created_at),
        updated_at=_as_utc(inventory_session.updated_at),
        total_scans=total_scans,
        matched_scans=matched_scans,
    )


def _scan_count_subquery():
    return (
        select(
            ScanRecord.session_id.label("session_id"),
            func.count(ScanRecord.id).label("total_scans"),
            func.sum(case((ScanRecord.status == "matched", 1), else_=0)).label("matched_scans"),
        )
        .group_by(ScanRecord.session_id)
        .subquery()
    )


def add_inventory_session(db: Session, name: str) -> InventorySession:
    """Stage a new session in the caller's transaction."""
    cleaned_name = name.strip()
    if not cleaned_name or len(cleaned_name) > 200 or "\x00" in cleaned_name:
        raise AppError(
            422,
            "validation_error",
            translate("api.request_invalid"),
            [{"field": "body.name", "message": translate("sessions.name_invalid")}],
        )

    inventory_session = InventorySession(name=cleaned_name)
    db.add(inventory_session)
    return inventory_session


def create_inventory_session(db: Session, name: str) -> SessionResponse:
    inventory_session = add_inventory_session(db, name)
    db.commit()
    db.refresh(inventory_session)
    return _session_response(inventory_session, total_scans=0, matched_scans=0)


def list_inventory_sessions(db: Session) -> list[SessionResponse]:
    scan_counts = _scan_count_subquery()
    statement = (
        select(
            InventorySession,
            func.coalesce(scan_counts.c.total_scans, 0),
            func.coalesce(scan_counts.c.matched_scans, 0),
        )
        .outerjoin(scan_counts, scan_counts.c.session_id == InventorySession.id)
        .order_by(InventorySession.updated_at.desc(), InventorySession.created_at.desc(), InventorySession.id.desc())
    )
    rows = db.execute(statement).all()
    return [
        _session_response(
            inventory_session,
            total_scans=int(total_scans),
            matched_scans=int(matched_scans),
        )
        for inventory_session, total_scans, matched_scans in rows
    ]


def delete_inventory_session(db: Session, session_id: uuid.UUID) -> None:
    inventory_session = db.get(InventorySession, session_id)
    if inventory_session is None:
        raise AppError(404, "not_found", translate("sessions.session_not_found"))

    try:
        db.execute(delete(ScanRecord).where(ScanRecord.session_id == session_id))
        db.delete(inventory_session)
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise


def get_inventory_session(db: Session, session_id: uuid.UUID) -> SessionResponse:
    inventory_session = db.get(InventorySession, session_id)
    if inventory_session is None:
        raise AppError(404, "not_found", translate("sessions.session_not_found"))

    counts = db.execute(
        select(
            func.count(ScanRecord.id),
            func.coalesce(func.sum(case((ScanRecord.status == "matched", 1), else_=0)), 0),
        ).where(ScanRecord.session_id == session_id)
    ).one()
    return _session_response(
        inventory_session,
        total_scans=int(counts[0]),
        matched_scans=int(counts[1]),
    )
