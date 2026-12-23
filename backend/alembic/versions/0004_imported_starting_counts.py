"""Store imported item counts separately from scan attempts.

Revision ID: 0004_imported_starting_counts
Revises: 0003_count_corrections
"""

import sqlalchemy as sa
from alembic import op

revision = "0004_imported_starting_counts"
down_revision = "0003_count_corrections"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "imported_starting_counts",
        sa.Column("session_id", sa.Uuid(), sa.ForeignKey("inventory_sessions.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("catalog_item_id", sa.Uuid(), primary_key=True),
        sa.Column("company_name", sa.String(200), nullable=False),
        sa.Column("article_number", sa.String(160), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("ean", sa.String(64), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.Column("unit_price_cents", sa.BigInteger(), nullable=True),
        sa.Column("total_price_cents", sa.BigInteger(), nullable=False),
        sa.CheckConstraint("quantity > 0", name="ck_imported_starting_count_quantity"),
    )


def downgrade() -> None:
    op.drop_table("imported_starting_counts")
