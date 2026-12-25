"""Keep inventory history when items are removed from the catalog.

Revision ID: 0006_retain_inventory_history
Revises: 0005_quantity_scans
"""

import sqlalchemy as sa
from alembic import op

revision = "0006_retain_inventory_history"
down_revision = "0005_quantity_scans"
branch_labels = None
depends_on = None

_SCAN_CATALOG_FK = "fk_scan_records_catalog_item_id_catalog_items"


def upgrade() -> None:
    op.drop_constraint(_SCAN_CATALOG_FK, "scan_records", type_="foreignkey")
    op.add_column("catalog_items", sa.Column("previous_inventory_item_id", sa.Uuid(), nullable=True))
    op.create_table(
        "retired_catalog_item_identities",
        sa.Column("company_id", sa.Uuid(), primary_key=True),
        sa.Column("article_number", sa.String(160), primary_key=True),
        sa.Column("ean", sa.String(64), primary_key=True),
        sa.Column("inventory_item_id", sa.Uuid(), nullable=False),
        sa.ForeignKeyConstraint(
            ["company_id"], ["companies.id"], name="fk_retired_catalog_identity_company", ondelete="CASCADE",
        ),
    )


def downgrade() -> None:
    # If retained scans no longer have live catalog rows, the old schema cannot
    # represent them. Let the FK reject the downgrade rather than deleting scans.
    op.create_foreign_key(
        _SCAN_CATALOG_FK, "scan_records", "catalog_items", ["catalog_item_id"], ["id"], ondelete="RESTRICT",
    )
    op.drop_table("retired_catalog_item_identities")
    op.drop_column("catalog_items", "previous_inventory_item_id")
