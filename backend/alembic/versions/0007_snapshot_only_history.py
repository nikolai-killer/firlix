"""Make the inventory history snapshot-only.

Revision ID: 0007_snapshot_only_history
Revises: 0006_retain_inventory_history
"""

import sqlalchemy as sa
from alembic import op

revision = "0007_snapshot_only_history"
down_revision = "0006_retain_inventory_history"
branch_labels = None
depends_on = None

_SCAN_MATCH_CHECK = (
    "(status = 'matched' AND company_name_at_scan IS NOT NULL AND article_number_at_scan IS NOT NULL "
    "AND ean_at_scan IS NOT NULL AND unit_price_at_scan IS NOT NULL) OR "
    "(status <> 'matched' AND unit_price_at_scan IS NULL)"
)

_PREFLIGHT_SQL = """
    DO $$
    DECLARE missing BIGINT;
    BEGIN
        SELECT COUNT(*) INTO missing
        FROM scan_records
        WHERE status = 'matched'
          AND (company_name_at_scan IS NULL OR company_name_at_scan ~ '^[[:space:]]*$'
               OR article_number_at_scan IS NULL OR article_number_at_scan ~ '^[[:space:]]*$'
               OR ean_at_scan IS NULL OR ean_at_scan ~ '^[[:space:]]*$');
        IF missing > 0 THEN
            RAISE EXCEPTION USING MESSAGE = '0007_snapshot_only_history aborted: ' || missing ||
                ' matched scans are missing copied fields (Supplier name, article number, EAN). No live catalog backfill was attempted.';
        END IF;
    END; $$
"""


def upgrade() -> None:
    op.execute("LOCK TABLE scan_records IN ACCESS EXCLUSIVE MODE")
    op.execute(sa.text(_PREFLIGHT_SQL))

    op.drop_constraint("ck_scan_match_snapshot", "scan_records", type_="check")
    op.create_check_constraint("ck_scan_match_snapshot", "scan_records", _SCAN_MATCH_CHECK)
    op.execute("DROP INDEX IF EXISTS ix_scan_records_catalog_item_id")
    op.drop_column("scan_records", "catalog_item_id")

    _migrate_imported_starting_counts()

    op.add_column("count_correction_requests", sa.Column("company_name", sa.String(length=200), nullable=True))
    op.add_column("count_correction_requests", sa.Column("article_number", sa.String(length=160), nullable=True))
    op.add_column("count_correction_requests", sa.Column("ean", sa.String(length=64), nullable=True))
    op.drop_column("count_correction_requests", "catalog_item_id")

    op.drop_table("retired_catalog_item_identities")
    op.drop_column("catalog_items", "previous_inventory_item_id")


def downgrade() -> None:
    raise RuntimeError(
        "0007_snapshot_only_history is intentionally irreversible: restoring catalog IDs would invent history that no longer exists."
    )


def _migrate_imported_starting_counts() -> None:
    op.rename_table("imported_starting_counts", "imported_starting_counts_0007_old")
    op.create_table(
        "imported_starting_counts",
        sa.Column("session_id", sa.Uuid(), nullable=False),
        sa.Column("company_name", sa.String(length=200), nullable=False),
        sa.Column("article_number", sa.String(length=160), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("ean", sa.String(length=64), nullable=False),
        sa.Column("quantity", sa.BigInteger(), nullable=False),
        sa.Column("unit_price_cents", sa.BigInteger(), nullable=True),
        sa.Column("total_price_cents", sa.BigInteger(), nullable=False),
        sa.ForeignKeyConstraint(
            ["session_id"], ["inventory_sessions.id"], name="fk_imported_starting_counts_session_id_inventory_sessions", ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("session_id", "company_name", "article_number", "ean", name="pk_imported_starting_counts"),
        sa.CheckConstraint("quantity > 0", name="ck_imported_starting_count_quantity"),
    )
    op.execute(
        sa.text(
            """
            INSERT INTO imported_starting_counts (
                session_id,
                company_name,
                article_number,
                description,
                ean,
                quantity,
                unit_price_cents,
                total_price_cents
            )
            SELECT
                session_id,
                company_name,
                article_number,
                MIN(description) AS description,
                ean,
                CAST(SUM(quantity) AS BIGINT) AS quantity,
                CASE
                    WHEN COUNT(*) = COUNT(unit_price_cents) AND MIN(unit_price_cents) = MAX(unit_price_cents)
                        THEN MIN(unit_price_cents)
                    ELSE NULL
                END AS unit_price_cents,
                CAST(SUM(total_price_cents) AS BIGINT) AS total_price_cents
            FROM imported_starting_counts_0007_old
            GROUP BY session_id, company_name, article_number, ean
            """
        )
    )
    op.drop_table("imported_starting_counts_0007_old")
