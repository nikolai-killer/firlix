from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.models import CatalogItem
from app.schemas.catalog_import import ImportCommitRow, ImportPreviewRow
from app.services.catalog import (
    _assert_item_unique,
    _validate_item_values,
    get_company,
)


def _row_values(row: ImportCommitRow) -> dict[str, str]:
    return {
        "articleNumber": row.article_number,
        "description": row.description,
        "ean": row.ean,
        "nettoPrice": format(row.netto_price, "f"),
    }


def _rejected(row: ImportCommitRow, reason: str) -> ImportPreviewRow:
    return ImportPreviewRow(
        lineNumber=row.line_number,
        accepted=False,
        values=_row_values(row),
        reason=f"Line {row.line_number}: {reason}",
    )


def commit_import(
    db: Session, company_id, rows: list[ImportCommitRow]
) -> dict:
    """Revalidate and apply import rows atomically, reporting row conflicts."""
    get_company(db, company_id, active_only=True)
    outcomes: list[ImportPreviewRow] = []
    accepted_eans: dict[str, int] = {}
    seen_line_numbers: set[int] = set()

    try:
        for row in rows:
            if row.line_number in seen_line_numbers:
                outcomes.append(_rejected(row, "line number is repeated in the request."))
                continue
            seen_line_numbers.add(row.line_number)

            try:
                _validate_item_values(
                    article_number=row.article_number,
                    description=row.description,
                    ean=row.ean,
                    netto_price=row.netto_price,
                )
            except AppError as exc:
                outcomes.append(_rejected(row, exc.message))
                continue

            duplicate_line = accepted_eans.get(row.ean)
            if duplicate_line is not None:
                outcomes.append(
                    _rejected(
                        row,
                        f"EAN {row.ean} is already present on import line {duplicate_line}.",
                    )
                )
                continue

            existing = db.scalar(
                select(CatalogItem).where(
                    CatalogItem.company_id == company_id,
                    CatalogItem.article_number == row.article_number,
                )
            )
            try:
                _assert_item_unique(
                    db,
                    company_id=company_id,
                    article_number=row.article_number,
                    ean=row.ean,
                    exclude_id=existing.id if existing is not None else None,
                )
            except AppError as exc:
                outcomes.append(_rejected(row, exc.message))
                continue

            if existing is None:
                item = CatalogItem(
                    company_id=company_id,
                    article_number=row.article_number,
                    description=row.description,
                    ean=row.ean,
                    netto_price=row.netto_price,
                    is_active=True,
                )
                db.add(item)
            else:
                existing.description = row.description
                existing.ean = row.ean
                existing.netto_price = row.netto_price
                existing.is_active = True

            # Surface database failures while still inside the all-or-nothing batch.
            db.flush()
            accepted_eans[row.ean] = row.line_number
            outcomes.append(
                ImportPreviewRow(
                    lineNumber=row.line_number,
                    accepted=True,
                    values=_row_values(row),
                    reason=None,
                )
            )

        db.commit()
    except SQLAlchemyError as exc:
        db.rollback()
        raise AppError(
            503,
            "service_unavailable",
            "The database is temporarily unavailable; no import rows were saved.",
        ) from exc

    accepted_count = sum(outcome.accepted for outcome in outcomes)
    return {
        "rows": outcomes,
        "accepted_count": accepted_count,
        "rejected_count": len(outcomes) - accepted_count,
    }
