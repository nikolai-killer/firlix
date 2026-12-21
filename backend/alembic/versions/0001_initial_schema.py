"""Create the inventory scanning schema.

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-19
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None

UUID = postgresql.UUID(as_uuid=True)


def upgrade() -> None:
    op.create_table(
        "login_sessions",
        sa.Column("id", UUID, primary_key=True, nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("issued_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("token_hash", name="uq_login_sessions_token_hash"),
    )
    op.create_index("ix_login_sessions_expires_at", "login_sessions", ["expires_at"])

    op.create_table(
        "companies",
        sa.Column("id", UUID, primary_key=True, nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("discount_percent", sa.Numeric(5, 2), nullable=False),
        sa.Column("priority", sa.Numeric(14, 4), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("length(trim(name)) > 0", name="ck_companies_name_nonblank"),
        sa.CheckConstraint("discount_percent >= 0 AND discount_percent <= 100", name="ck_companies_discount_range"),
        sa.CheckConstraint("priority > -10000000000 AND priority < 10000000000", name="ck_companies_priority_finite"),
        sa.UniqueConstraint("priority", name="uq_companies_priority"),
    )

    op.create_table(
        "catalog_items",
        sa.Column("id", UUID, primary_key=True, nullable=False),
        sa.Column("company_id", UUID, nullable=False),
        sa.Column("article_number", sa.String(length=160), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("ean", sa.String(length=64), nullable=False),
        sa.Column("netto_price", sa.Numeric(12, 2), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["company_id"], ["companies.id"], ondelete="RESTRICT", name="fk_catalog_items_company_id_companies"),
        sa.UniqueConstraint("company_id", "article_number", name="uq_catalog_company_article"),
        sa.UniqueConstraint("company_id", "ean", name="uq_catalog_company_ean"),
        sa.CheckConstraint("length(trim(article_number)) > 0", name="ck_catalog_article_nonblank"),
        sa.CheckConstraint("length(trim(description)) > 0", name="ck_catalog_description_nonblank"),
        sa.CheckConstraint("length(trim(ean)) > 0", name="ck_catalog_ean_nonblank"),
        sa.CheckConstraint("netto_price >= 0", name="ck_catalog_price_nonnegative"),
    )
    op.create_index("ix_catalog_active_ean", "catalog_items", ["ean", "is_active"])
    op.create_index("ix_catalog_company_id", "catalog_items", ["company_id"])

    op.create_table(
        "inventory_sessions",
        sa.Column("id", UUID, primary_key=True, nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("length(trim(name)) > 0", name="ck_inventory_session_name_nonblank"),
    )

    op.create_table(
        "not_found_sound_preferences",
        sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
        sa.Column("sound_key", sa.String(length=32), server_default="fail1", nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("id = 1", name="ck_not_found_sound_singleton"),
        sa.CheckConstraint("sound_key IN ('fail1', 'fail2', 'fail3')", name="ck_not_found_sound_key"),
    )

    op.create_table(
        "scan_records",
        sa.Column("id", UUID, primary_key=True, nullable=False),
        sa.Column("session_id", UUID, nullable=False),
        sa.Column("client_request_id", UUID, nullable=False),
        sa.Column("scanned_ean", sa.String(length=64), nullable=False),
        sa.Column("scanned_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("status", sa.String(length=16), nullable=False),
        sa.Column("catalog_item_id", UUID, nullable=True),
        sa.Column("company_name_at_scan", sa.String(length=200), nullable=True),
        sa.Column("article_number_at_scan", sa.String(length=160), nullable=True),
        sa.Column("description_at_scan", sa.Text(), nullable=True),
        sa.Column("ean_at_scan", sa.String(length=64), nullable=True),
        sa.Column("netto_price_at_scan", sa.Numeric(12, 2), nullable=True),
        sa.Column("discount_percent_at_scan", sa.Numeric(5, 2), nullable=True),
        sa.Column("unit_price_at_scan", sa.Numeric(12, 2), nullable=True),
        sa.ForeignKeyConstraint(["session_id"], ["inventory_sessions.id"], ondelete="CASCADE", name="fk_scan_records_session_id_inventory_sessions"),
        sa.ForeignKeyConstraint(["catalog_item_id"], ["catalog_items.id"], ondelete="RESTRICT", name="fk_scan_records_catalog_item_id_catalog_items"),
        sa.UniqueConstraint("client_request_id", name="uq_scan_client_request_id"),
        sa.CheckConstraint("status IN ('matched', 'not_found', 'ambiguous')", name="ck_scan_status"),
        sa.CheckConstraint("length(trim(scanned_ean)) > 0", name="ck_scan_ean_nonblank"),
        sa.CheckConstraint("(status = 'matched' AND catalog_item_id IS NOT NULL AND unit_price_at_scan IS NOT NULL) OR (status <> 'matched' AND catalog_item_id IS NULL AND unit_price_at_scan IS NULL)", name="ck_scan_match_snapshot"),
    )
    op.create_index("ix_scan_session_time", "scan_records", ["session_id", "scanned_at", "id"])
    op.create_index("ix_scan_records_catalog_item_id", "scan_records", ["catalog_item_id"])


def downgrade() -> None:
    op.drop_index("ix_scan_records_catalog_item_id", table_name="scan_records")
    op.drop_index("ix_scan_session_time", table_name="scan_records")
    op.drop_table("scan_records")
    op.drop_table("not_found_sound_preferences")
    op.drop_table("inventory_sessions")
    op.drop_index("ix_catalog_company_id", table_name="catalog_items")
    op.drop_index("ix_catalog_active_ean", table_name="catalog_items")
    op.drop_table("catalog_items")
    op.drop_table("companies")
    op.drop_index("ix_login_sessions_expires_at", table_name="login_sessions")
    op.drop_table("login_sessions")
