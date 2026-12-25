"""Session-scoped semicolon CSV export using the item-view aggregation."""

import csv
import io
import re
import unicodedata
import uuid
from dataclasses import dataclass
from datetime import UTC
from decimal import Decimal
from zoneinfo import ZoneInfo

from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.localization import translate
from app.models import InventorySession
from app.services.session_summaries import format_money, get_item_summaries

CSV_HEADERS = (
    "Firma",
    "EAN-Nummer",
    "Artikel-Nr",
    "Bezeichnung",
    "Preis",
    "Anzahl",
    "Gesamtpreis",
)
# Quote only the header to distinguish reversible exports from the legacy writer.
# The parsed column names, separator and Excel safety convention stay the same.
REVERSIBLE_CSV_HEADER = ";".join(f'"{column}"' for column in CSV_HEADERS)
CSV_TOTAL_LABEL = "Gesamtpreis:"
_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")
_BERLIN = ZoneInfo("Europe/Berlin")
_INVALID_FILENAME_CHARS = re.compile(r'[\x00-\x1f\x7f-\x9f<>:"/\\|?*]+')
_WINDOWS_DEVICE = re.compile(r"(CON|PRN|AUX|NUL|CONIN\$|CONOUT\$|(?:COM|LPT)[1-9¹²³]) *\.", re.IGNORECASE)
_MAX_FILENAME_BYTES = 255


@dataclass(frozen=True)
class SessionCsvExport:
    content: bytes
    filename: str
    ascii_filename: str


def export_session_csv(db: Session, session_id: uuid.UUID) -> SessionCsvExport:
    """Return the session's named, Excel-compatible UTF-8 CSV download."""

    inventory_session = db.get(InventorySession, session_id)
    if inventory_session is None:
        raise AppError(404, "not_found", translate("session_summaries.session_not_found"))

    summaries = get_item_summaries(db, session_id)
    output = io.StringIO(newline="")
    writer = csv.writer(output, delimiter=";", lineterminator="\r\n")
    output.write(f"{REVERSIBLE_CSV_HEADER}\r\n")
    total_price = Decimal("0.00")
    for summary in summaries:
        total_price += Decimal(summary.summed_price)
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
    writer.writerow(("", "", "", "", "", CSV_TOTAL_LABEL, format_money(total_price)))

    created_at = inventory_session.created_at
    if created_at.tzinfo is None:
        created_at = created_at.replace(tzinfo=UTC)
    date_suffix = f"-{created_at.astimezone(_BERLIN).date().isoformat()}.csv"
    name = inventory_session.name
    ascii_name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode("ascii")
    return SessionCsvExport(
        content=output.getvalue().encode("utf-8-sig"),
        filename=_portable_filename(name, date_suffix),
        ascii_filename=_portable_filename(ascii_name, date_suffix),
    )


def _portable_filename(name: str, suffix: str) -> str:
    stem = _INVALID_FILENAME_CHARS.sub("-", name).strip(" .")
    if _WINDOWS_DEVICE.match(stem):
        stem = "_" + stem
    limit = _MAX_FILENAME_BYTES - len(suffix)  # The date and extension are ASCII.
    stem = stem.encode("utf-8")[:limit].decode("utf-8", "ignore").rstrip(" .")
    return (stem or "inventory-session") + suffix


def unescape_csv_text(value: str, *, reversible: bool) -> str:
    if value.startswith("'"):
        tail = value.lstrip("'") if reversible else value[1:]
        if tail.startswith(_FORMULA_PREFIXES):
            return value[1:]
    return value


def _escape_formula_text(value: str) -> str:
    # Add one apostrophe to any run already followed by a formula prefix.
    if value.lstrip("'").startswith(_FORMULA_PREFIXES):
        return "'" + value
    return value
