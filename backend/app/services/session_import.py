"""Validate and atomically restore one Firlix session-summary CSV."""

import csv
import io
import re
from codecs import BOM_UTF16_BE, BOM_UTF16_LE
from dataclasses import dataclass, replace

from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.localization import translate
from app.models import ImportedStartingCount
from app.schemas.sessions import SessionResponse
from app.services.session_export import CSV_HEADERS, CSV_TOTAL_LABEL, REVERSIBLE_CSV_HEADER, unescape_csv_text
from app.services.session_summaries import ItemKey, VARIABLE_UNIT_PRICE
from app.services.sessions import add_inventory_session, get_inventory_session

MAX_SESSION_CSV_BYTES = 5 * 1024 * 1024
_MAX_BIGINT = 2**63 - 1
_MONEY = re.compile(r"[0-9]{1,25}(?:[.,][0-9]{1,2})?")
_QUANTITY = re.compile(r"[0-9]{1,19}")
_FOOTER_PREFIX = ["", "", "", "", "", CSV_TOTAL_LABEL]


@dataclass(frozen=True)
class _CsvItem:
    item: ItemKey
    description: str
    unit_cents: int | None
    quantity: int
    total_cents: int


def import_session_csv(db: Session, name: str, content: bytes) -> SessionResponse:
    rows = _parse_export(content)
    with db.begin():
        inventory_session = add_inventory_session(db, name)
        db.flush()
        for row in rows:
            company_name, article_number, ean = row.item
            db.add(ImportedStartingCount(
                session_id=inventory_session.id,
                company_name=company_name,
                article_number=article_number,
                ean=ean,
                description=row.description,
                quantity=row.quantity,
                unit_price_cents=row.unit_cents,
                total_price_cents=row.total_cents,
            ))
        db.flush()
        return get_inventory_session(db, inventory_session.id)


def _parse_export(content: bytes) -> list[_CsvItem]:
    if len(content) > MAX_SESSION_CSV_BYTES:
        raise _invalid("file_too_large", status=413)
    try:
        encoding = "utf-16" if content.startswith((BOM_UTF16_BE, BOM_UTF16_LE)) else "utf-8-sig"
        text = content.decode(encoding)
    except UnicodeError as error:
        raise _invalid("encoding") from error

    if not text.strip():
        raise _invalid("empty")
    stream = io.StringIO(text, newline="")
    reversible = stream.readline().rstrip("\r\n") == REVERSIBLE_CSV_HEADER
    stream.seek(0)
    reader = csv.reader(stream, delimiter=";", strict=True)
    line = 1
    try:
        if tuple(next(reader, [])) != CSV_HEADERS:
            raise _invalid("header")
        rows: dict[ItemKey, _CsvItem] = {}
        footer_total: int | None = None
        footer_line = 0
        while True:
            line = reader.line_num + 1
            cells = next(reader, None)
            if cells is None:
                break
            if not cells:
                continue
            if footer_total is not None or len(cells) != len(CSV_HEADERS):
                raise _invalid("row", line)
            if cells[:-1] == _FOOTER_PREFIX:
                footer_total = _money_cents(cells[-1], line)
                footer_line = line
            else:
                row = _parse_item(cells, line, reversible=reversible)
                previous = rows.get(row.item)
                rows[row.item] = row if previous is None else _combine_rows(previous, row, line)
    except csv.Error as error:
        raise _invalid("row", line) from error

    if not rows:
        raise _invalid("empty")
    if footer_total is None:
        raise _invalid("footer")
    if footer_total != sum(row.total_cents for row in rows.values()):
        raise _invalid("total", footer_line)
    return list(rows.values())


def _parse_item(cells: list[str], line: int, *, reversible: bool) -> _CsvItem:
    supplier, ean, article, description = (unescape_csv_text(value, reversible=reversible) for value in cells[:4])
    if any(not value.strip() for value in (supplier, ean, article)) or any(
        "\x00" in value for value in (supplier, ean, article, description)
    ):
        raise _invalid("row", line)
    if len(supplier) > 200 or len(article) > 160 or len(ean) > 64:
        raise _invalid("row", line)

    price, count, total = cells[4:]
    quantity = int(count.strip()) if _QUANTITY.fullmatch(count.strip()) else 0
    if not 1 <= quantity <= _MAX_BIGINT:
        raise _invalid("quantity", line)
    unit_cents = None if price.strip() == VARIABLE_UNIT_PRICE else _money_cents(price, line)
    total_cents = _money_cents(total, line)
    if total_cents > _MAX_BIGINT:
        raise _invalid("price", line)
    if unit_cents is not None and unit_cents * quantity != total_cents:
        raise _invalid("total", line)
    return _CsvItem((supplier, article, ean), description, unit_cents, quantity, total_cents)


def _combine_rows(first: _CsvItem, other: _CsvItem, line: int) -> _CsvItem:
    quantity = first.quantity + other.quantity
    total_cents = first.total_cents + other.total_cents
    if quantity > _MAX_BIGINT:
        raise _invalid("quantity", line)
    if total_cents > _MAX_BIGINT:
        raise _invalid("price", line)
    return replace(
        first,
        quantity=quantity,
        total_cents=total_cents,
        unit_cents=first.unit_cents if first.unit_cents == other.unit_cents else None,
    )


def _money_cents(value: str, line: int) -> int:
    value = value.strip()
    if not _MONEY.fullmatch(value):
        raise _invalid("price", line)
    whole, _, fraction = value.replace(",", ".").partition(".")
    return int(whole) * 100 + int(fraction.ljust(2, "0"))


def _invalid(reason: str, line: int | None = None, *, status: int = 422) -> AppError:
    message = translate(f"session_import.{reason}")
    if line is not None:
        message = translate("imports.row_prefix", line_number=line, reason=message)
    return AppError(status, "invalid_session_import", message)
