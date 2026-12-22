"""Add idempotency receipts for count corrections and removed scans.

Revision ID: 0003_count_corrections
Revises: 0002_catalog_cleanup
"""

import sqlalchemy as sa
from alembic import op

revision = "0003_count_corrections"
down_revision = "0002_catalog_cleanup"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "count_correction_requests",
        sa.Column("session_id", sa.Uuid(), sa.ForeignKey("inventory_sessions.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("request_id", sa.Uuid(), primary_key=True),
        sa.Column("catalog_item_id", sa.Uuid(), nullable=False),
        sa.Column("quantity", sa.BigInteger(), nullable=False),
    )
    op.create_table(
        "removed_scan_requests",
        sa.Column("request_id", sa.Uuid(), primary_key=True),
        sa.Column("session_id", sa.Uuid(), sa.ForeignKey("inventory_sessions.id", ondelete="CASCADE"), nullable=False),
        sa.Column("scanned_ean", sa.String(64), nullable=False),
    )
    op.create_index("ix_removed_scan_requests_session_id", "removed_scan_requests", ["session_id"])


def downgrade() -> None:
    op.drop_table("removed_scan_requests")
    op.drop_table("count_correction_requests")
