"""Record quantity attempts and the units they still contribute.

Revision ID: 0005_quantity_scans
Revises: 0004_imported_starting_counts
"""

import sqlalchemy as sa
from alembic import op

revision = "0005_quantity_scans"
down_revision = "0004_imported_starting_counts"
branch_labels = None
depends_on = None

_ITEM_STATUSES = "'matched', 'not_found', 'ambiguous'"
_QUANTITY_STATUSES = "'quantity_set', 'quantity_added', 'quantity_zero', 'quantity_no_item'"


def upgrade() -> None:
    op.add_column("scan_records", sa.Column("scanner_id", sa.Uuid(), nullable=True))
    op.add_column("scan_records", sa.Column("quantity_target_id", sa.Uuid(), nullable=True))
    op.add_column("scan_records", sa.Column("units", sa.Integer(), server_default="0", nullable=False))
    op.add_column("scan_records", sa.Column("quantity_after_scan", sa.BigInteger(), nullable=True))
    op.execute("UPDATE scan_records SET units = 1 WHERE status = 'matched'")
    op.create_foreign_key(
        "fk_scan_quantity_target", "scan_records", "scan_records", ["quantity_target_id"], ["id"],
        ondelete="CASCADE",
    )
    op.drop_constraint("ck_scan_status", "scan_records", type_="check")
    op.create_check_constraint("ck_scan_status", "scan_records", f"status IN ({_ITEM_STATUSES}, {_QUANTITY_STATUSES})")
    op.create_check_constraint(
        "ck_scan_quantity_contribution", "scan_records",
        "(status = 'matched' AND units = 1 AND quantity_target_id IS NULL AND quantity_after_scan IS NULL) OR "
        "(status IN ('quantity_set', 'quantity_added') AND units >= 0 AND quantity_target_id IS NOT NULL "
        "AND quantity_after_scan IS NOT NULL AND quantity_after_scan > 0) OR "
        "(status IN ('not_found', 'ambiguous', 'quantity_zero', 'quantity_no_item') "
        "AND units = 0 AND quantity_target_id IS NULL AND quantity_after_scan IS NULL)",
    )
    op.create_index("ix_scan_quantity_target", "scan_records", ["quantity_target_id"])
    op.create_index("ix_scan_scanner_time", "scan_records", ["session_id", "scanner_id", "scanned_at", "id"])


def downgrade() -> None:
    # Older releases cannot represent quantity attempts or their contributions.
    op.execute(f"DELETE FROM scan_records WHERE status IN ({_QUANTITY_STATUSES})")
    op.drop_index("ix_scan_scanner_time", table_name="scan_records")
    op.drop_index("ix_scan_quantity_target", table_name="scan_records")
    op.drop_constraint("ck_scan_quantity_contribution", "scan_records", type_="check")
    op.drop_constraint("ck_scan_status", "scan_records", type_="check")
    op.create_check_constraint("ck_scan_status", "scan_records", f"status IN ({_ITEM_STATUSES})")
    op.drop_constraint("fk_scan_quantity_target", "scan_records", type_="foreignkey")
    op.drop_column("scan_records", "quantity_after_scan")
    op.drop_column("scan_records", "units")
    op.drop_column("scan_records", "quantity_target_id")
    op.drop_column("scan_records", "scanner_id")
