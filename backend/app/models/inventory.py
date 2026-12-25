import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, Index, Integer, Numeric, String, Text, UniqueConstraint, Uuid, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base


class InventorySession(Base):
    __tablename__ = "inventory_sessions"
    __table_args__ = (CheckConstraint("length(trim(name)) > 0", name="ck_inventory_session_name_nonblank"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now())


class ScanRecord(Base):
    __tablename__ = "scan_records"
    __table_args__ = (
        UniqueConstraint("client_request_id", name="uq_scan_client_request_id"),
        CheckConstraint(
            "status IN ('matched', 'not_found', 'ambiguous', 'quantity_set', 'quantity_added', "
            "'quantity_zero', 'quantity_no_item')", name="ck_scan_status",
        ),
        CheckConstraint("length(trim(scanned_ean)) > 0", name="ck_scan_ean_nonblank"),
        CheckConstraint("(status = 'matched' AND catalog_item_id IS NOT NULL AND unit_price_at_scan IS NOT NULL) OR (status <> 'matched' AND catalog_item_id IS NULL AND unit_price_at_scan IS NULL)", name="ck_scan_match_snapshot"),
        CheckConstraint(
            "(status = 'matched' AND units = 1 AND quantity_target_id IS NULL AND quantity_after_scan IS NULL) OR "
            "(status IN ('quantity_set', 'quantity_added') AND units >= 0 AND quantity_target_id IS NOT NULL "
            "AND quantity_after_scan IS NOT NULL AND quantity_after_scan > 0) OR "
            "(status IN ('not_found', 'ambiguous', 'quantity_zero', 'quantity_no_item') "
            "AND units = 0 AND quantity_target_id IS NULL AND quantity_after_scan IS NULL)",
            name="ck_scan_quantity_contribution",
        ),
        Index("ix_scan_session_time", "session_id", "scanned_at", "id"),
        Index("ix_scan_quantity_target", "quantity_target_id"),
        Index("ix_scan_scanner_time", "session_id", "scanner_id", "scanned_at", "id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    session_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("inventory_sessions.id", ondelete="CASCADE"), nullable=False)
    client_request_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    scanned_ean: Mapped[str] = mapped_column(String(64), nullable=False)
    scanned_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    status: Mapped[str] = mapped_column(String(16), nullable=False)
    # Historical grouping ID, independent of the lifetime of the catalog row.
    catalog_item_id: Mapped[uuid.UUID | None] = mapped_column(Uuid(as_uuid=True), nullable=True)
    company_name_at_scan: Mapped[str | None] = mapped_column(String(200), nullable=True)
    article_number_at_scan: Mapped[str | None] = mapped_column(String(160), nullable=True)
    description_at_scan: Mapped[str | None] = mapped_column(Text, nullable=True)
    ean_at_scan: Mapped[str | None] = mapped_column(String(64), nullable=True)
    netto_price_at_scan: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    discount_percent_at_scan: Mapped[Decimal | None] = mapped_column(Numeric(5, 2), nullable=True)
    unit_price_at_scan: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    scanner_id: Mapped[uuid.UUID | None] = mapped_column(Uuid(as_uuid=True))
    quantity_target_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("scan_records.id", name="fk_scan_quantity_target", ondelete="CASCADE"),
    )
    # Corrections consume units, but the original result remains in scan history.
    units: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    quantity_after_scan: Mapped[int | None] = mapped_column(BigInteger)
    quantity_target: Mapped["ScanRecord | None"] = relationship(remote_side=[id], back_populates="quantity_scans")
    quantity_scans: Mapped[list["ScanRecord"]] = relationship(
        back_populates="quantity_target", passive_deletes="all",
        order_by=lambda: (ScanRecord.scanned_at.desc(), ScanRecord.id.desc()),
    )

    @property
    def counted_units(self) -> int:
        return self.units + sum(scan.units for scan in self.quantity_scans)


class ImportedStartingCount(Base):
    __tablename__ = "imported_starting_counts"
    __table_args__ = (CheckConstraint("quantity > 0", name="ck_imported_starting_count_quantity"),)

    session_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("inventory_sessions.id", ondelete="CASCADE"), primary_key=True)
    # Historical identity: a later catalog deletion must not erase these counts.
    catalog_item_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    company_name: Mapped[str] = mapped_column(String(200), nullable=False)
    article_number: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    ean: Mapped[str] = mapped_column(String(64), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    # A missing unit price represents a "Varies" row; only its total is known.
    unit_price_cents: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    total_price_cents: Mapped[int] = mapped_column(BigInteger, nullable=False)


class CountCorrectionRequest(Base):
    """Receipt for a successful correction, retained only for idempotency."""

    __tablename__ = "count_correction_requests"

    session_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("inventory_sessions.id", ondelete="CASCADE"), primary_key=True)
    request_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    # A retry must still work if the catalog item has since been deleted.
    catalog_item_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    quantity: Mapped[int] = mapped_column(BigInteger, nullable=False)


class RemovedScanRequest(Base):
    """Keep a transport retry from restoring a scan removed by undo or correction."""

    __tablename__ = "removed_scan_requests"
    __table_args__ = (Index("ix_removed_scan_requests_session_id", "session_id"),)

    request_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    session_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("inventory_sessions.id", ondelete="CASCADE"), nullable=False)
    scanned_ean: Mapped[str] = mapped_column(String(64), nullable=False)
