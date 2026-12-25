import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, Numeric, String, Text, UniqueConstraint, Uuid, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base


class Company(Base):
    __tablename__ = "companies"
    __table_args__ = (
        CheckConstraint("length(trim(name)) > 0", name="ck_companies_name_nonblank"),
        CheckConstraint("discount_percent >= 0 AND discount_percent <= 100", name="ck_companies_discount_range"),
        CheckConstraint("priority > -10000000000 AND priority < 10000000000", name="ck_companies_priority_finite"),
        UniqueConstraint("priority", name="uq_companies_priority"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    discount_percent: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    priority: Mapped[Decimal] = mapped_column(Numeric(14, 4), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now())

    items: Mapped[list["CatalogItem"]] = relationship(back_populates="company", passive_deletes=True)


class CatalogItem(Base):
    __tablename__ = "catalog_items"
    __table_args__ = (
        UniqueConstraint("company_id", "article_number", name="uq_catalog_company_article"),
        UniqueConstraint("company_id", "ean", name="uq_catalog_company_ean"),
        CheckConstraint("length(trim(article_number)) > 0", name="ck_catalog_article_nonblank"),
        CheckConstraint("length(trim(description)) > 0", name="ck_catalog_description_nonblank"),
        CheckConstraint("length(trim(ean)) > 0", name="ck_catalog_ean_nonblank"),
        CheckConstraint("netto_price >= 0", name="ck_catalog_price_nonnegative"),
        Index("ix_catalog_ean", "ean"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    company_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("companies.id", ondelete="RESTRICT"), nullable=False)
    article_number: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    ean: Mapped[str] = mapped_column(String(64), nullable=False)
    netto_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now())
    previous_inventory_item_id: Mapped[uuid.UUID | None] = mapped_column(Uuid(as_uuid=True))

    company: Mapped[Company] = relationship(back_populates="items")

    @property
    def inventory_item_id(self) -> uuid.UUID:
        return self.previous_inventory_item_id or self.id


class RetiredCatalogItemIdentity(Base):
    """Keep only the key needed to continue a count after a catalog item is reimported."""

    __tablename__ = "retired_catalog_item_identities"

    company_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("companies.id", name="fk_retired_catalog_identity_company", ondelete="CASCADE"),
        primary_key=True,
    )
    article_number: Mapped[str] = mapped_column(String(160), primary_key=True)
    ean: Mapped[str] = mapped_column(String(64), primary_key=True)
    inventory_item_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
