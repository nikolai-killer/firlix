"""Normalize catalog priorities and remove inactive catalog flags.

Revision ID: 0002_catalog_cleanup
Revises: 0001_initial_schema
Create Date: 2026-12-21
"""

from __future__ import annotations

from decimal import Decimal

import sqlalchemy as sa
from alembic import op

revision = "0002_catalog_cleanup"
down_revision = "0001_initial_schema"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    if _needs_priority_normalization(bind):
        _normalize_company_priorities(bind)
    _ensure_company_priority_unique(bind, inspector)
    _drop_index_if_exists(inspector, "catalog_items", "ix_catalog_active_ean")
    _create_index_if_missing(inspector, "catalog_items", "ix_catalog_ean", ["ean"])
    _drop_column_if_exists(bind, inspector, "companies", "is_active")
    _drop_column_if_exists(bind, inspector, "catalog_items", "is_active")


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    _add_column_if_missing(
        bind,
        inspector,
        "companies",
        sa.Column("is_active", sa.Boolean(), server_default=sa.true(), nullable=False),
    )
    _add_column_if_missing(
        bind,
        inspector,
        "catalog_items",
        sa.Column("is_active", sa.Boolean(), server_default=sa.true(), nullable=False),
    )
    _drop_index_if_exists(inspector, "catalog_items", "ix_catalog_ean")
    _create_index_if_missing(inspector, "catalog_items", "ix_catalog_active_ean", ["ean", "is_active"])
    _drop_company_priority_unique(bind, inspector)


def _needs_priority_normalization(bind) -> bool:
    distinct_priority_count = bind.scalar(
        sa.text("SELECT COUNT(DISTINCT priority) FROM companies")
    )
    company_count = bind.scalar(sa.text("SELECT COUNT(*) FROM companies"))
    return bool(company_count and distinct_priority_count is not None and distinct_priority_count != company_count)


def _normalize_company_priorities(bind) -> None:
    rows = bind.execute(
        sa.text("SELECT id FROM companies ORDER BY priority, created_at, id")
    ).fetchall()
    for index, row in enumerate(rows, start=1):
        bind.execute(
            sa.text("UPDATE companies SET priority = :priority WHERE id = :id"),
            {"priority": Decimal(index), "id": row[0]},
        )


def _ensure_company_priority_unique(bind, inspector) -> None:
    if _unique_constraint_exists(inspector, "companies", "uq_companies_priority", ["priority"]):
        return
    if bind.dialect.name == "sqlite":
        with op.batch_alter_table("companies") as batch_op:
            batch_op.create_unique_constraint("uq_companies_priority", ["priority"])
    else:
        op.create_unique_constraint("uq_companies_priority", "companies", ["priority"])


def _drop_company_priority_unique(bind, inspector) -> None:
    if not _unique_constraint_exists(inspector, "companies", "uq_companies_priority", ["priority"]):
        return
    if bind.dialect.name == "sqlite":
        with op.batch_alter_table("companies") as batch_op:
            batch_op.drop_constraint("uq_companies_priority", type_="unique")
    else:
        op.drop_constraint("uq_companies_priority", "companies", type_="unique")


def _drop_index_if_exists(inspector, table_name: str, index_name: str) -> None:
    if _index_exists(inspector, table_name, index_name):
        op.drop_index(index_name, table_name=table_name)


def _create_index_if_missing(inspector, table_name: str, index_name: str, columns: list[str]) -> None:
    if not _index_exists(inspector, table_name, index_name):
        op.create_index(index_name, table_name, columns)


def _drop_column_if_exists(bind, inspector, table_name: str, column_name: str) -> None:
    if not _column_exists(inspector, table_name, column_name):
        return
    if bind.dialect.name == "sqlite":
        with op.batch_alter_table(table_name) as batch_op:
            batch_op.drop_column(column_name)
    else:
        op.drop_column(table_name, column_name)


def _add_column_if_missing(bind, inspector, table_name: str, column: sa.Column) -> None:
    if _column_exists(inspector, table_name, column.name):
        return
    if bind.dialect.name == "sqlite":
        with op.batch_alter_table(table_name) as batch_op:
            batch_op.add_column(column)
    else:
        op.add_column(table_name, column)


def _unique_constraint_exists(inspector, table_name: str, constraint_name: str, column_names: list[str]) -> bool:
    wanted = tuple(column_names)
    for constraint in inspector.get_unique_constraints(table_name):
        existing_columns = tuple(constraint.get("column_names") or ())
        if constraint.get("name") == constraint_name or existing_columns == wanted:
            return True
    return False


def _index_exists(inspector, table_name: str, index_name: str) -> bool:
    return any(index.get("name") == index_name for index in inspector.get_indexes(table_name))


def _column_exists(inspector, table_name: str, column_name: str) -> bool:
    return any(column.get("name") == column_name for column in inspector.get_columns(table_name))
