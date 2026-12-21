"""Session-scoped semicolon CSV export using the item-view aggregation."""

import csv
import io
import uuid

from sqlalchemy.orm import Session

from app.services.session_summaries import get_item_summaries

CSV_HEADERS = (
    "Firma",
    "EAN-Nummer",
    "Artikel-Nr",
    "Bezeichnung",
    "Preis",
    "Anzahl",
    "Gesamtpreis",
)
_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def export_session_csv(db: Session, session_id: uuid.UUID) -> bytes:
    """Return one UTF-8 CSV document, including headers for empty sessions."""

    summaries = get_item_summaries(db, session_id)
    output = io.StringIO(newline="")
    writer = csv.writer(output, delimiter=";", lineterminator="\r\n")
    writer.writerow(CSV_HEADERS)
    for summary in summaries:
        writer.writerow(
            (
                _escape_formula_text(summary.company_name),
                _escape_formula_text(summary.ean),
                _escape_formula_text(summary.article_number),
                _escape_formula_text(summary.description),
                summary.unit_price,
                summary.count,
                summary.summed_price,
            )
        )
    return output.getvalue().encode("utf-8")


def _escape_formula_text(value: str) -> str:
    if value.startswith(_FORMULA_PREFIXES):
        return "'" + value
    return value
