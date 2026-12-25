"""Validate and atomically restore one Firlix session-summary CSV."""

import csv
import io
import re
from codecs import BOM_UTF16_BE, BOM_UTF16_LE
from collections import defaultdict
from dataclasses import dataclass
from itertools import batched, product

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.localization import translate
from app.models import CatalogItem, Company, ImportedStartingCount
from app.schemas.sessions import SessionResponse
from app.services.session_export import CSV_HEADERS, CSV_TOTAL_LABEL, unescape_csv_text
from app.services.session_summaries import VARIABLE_UNIT_PRICE
from app.services.sessions import add_inventory_session, get_inventory_session

MAX_SESSION_CSV_BYTES = 5 * 1024 * 1024
_MONEY = re.compile(r"[0-9]{1,25}(?:[.,][0-9]{1,2})?")
_QUANTITY = re.compile(r"[0-9]{1,10}")
_FOOTER_PREFIX = ["", "", "", "", "", CSV_TOTAL_LABEL]


@dataclass(frozen=True)
class _CsvItem:
    line: int
    supplier: str
    ean: str
    article: str
    description: str
    unit_cents: int | None
    quantity: int
    total_cents: int


def import_session_csv(db: Session, name: str, content: bytes) -> SessionResponse:
    rows = _parse_export(content)
    with db.begin():
        inventory_session = add_inventory_session(db, name)
        matches = _match_catalog(db, rows)
        db.flush()
        for row, (item, supplier) in zip(rows, matches, strict=True):
            db.add(ImportedStartingCount(
                session_id=inventory_session.id,
                catalog_item_id=item.inventory_item_id,
                company_name=supplier.name,
                article_number=item.article_number,
                ean=item.ean,
                description=(row.description if row.description == item.description else unescape_csv_text(row.description)),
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
        encoding = "utf-16" if content.startswith((BOM_UTF16_LE, BOM_UTF16_BE)) else "utf-8-sig"
        text = content.decode(encoding)
    except UnicodeError as error:
        raise _invalid("encoding") from error

    if not text.strip():
        raise _invalid("empty")
    reader = csv.reader(io.StringIO(text, newline=""), delimiter=";", strict=True)
    line = 1
    try:
        if tuple(next(reader, [])) != CSV_HEADERS:
            raise _invalid("header")
        rows: list[_CsvItem] = []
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
                rows.append(_parse_item(cells, line))
    except csv.Error as error:
        raise _invalid("row", line) from error

    if not rows:
        raise _invalid("empty")
    if footer_total is None:
        raise _invalid("footer")
    if footer_total != sum(row.total_cents for row in rows):
        raise _invalid("total", footer_line)
    return rows


def _parse_item(cells: list[str], line: int) -> _CsvItem:
    supplier, ean, article, description, price, count, total = cells
    if any(not unescape_csv_text(value).strip() or "\x00" in value for value in cells[:4]):
        raise _invalid("row", line)
    quantity = int(count.strip()) if _QUANTITY.fullmatch(count.strip()) else 0
    if not 1 <= quantity <= 2**31 - 1:
        raise _invalid("quantity", line)
    unit_cents = None if price.strip() == VARIABLE_UNIT_PRICE else _money_cents(price, line)
    total_cents = _money_cents(total, line)
    if total_cents > 2**63 - 1:
        raise _invalid("price", line)
    if unit_cents is not None and unit_cents * quantity != total_cents:
        raise _invalid("total", line)
    return _CsvItem(line, supplier, ean, article, description, unit_cents, quantity, total_cents)


def _money_cents(value: str, line: int) -> int:
    value = value.strip()
    if not _MONEY.fullmatch(value):
        raise _invalid("price", line)
    whole, _, fraction = value.replace(",", ".").partition(".")
    return int(whole) * 100 + int(fraction.ljust(2, "0"))


def _csv_text_candidates(value: str) -> tuple[str, ...]:
    unescaped = unescape_csv_text(value)
    # A literal apostrophe is allowed too; reject the row if both match.
    return (value,) if unescaped == value else (value, unescaped)


def _match_catalog(db: Session, rows: list[_CsvItem]) -> list[tuple[CatalogItem, Company]]:
    eans = {ean for row in rows for ean in _csv_text_candidates(row.ean)}
    catalog = defaultdict(list)
    for batch in batched(eans, 500):
        for item, supplier in db.execute(
            select(CatalogItem, Company).join(Company, CatalogItem.company_id == Company.id)
            .where(CatalogItem.ean.in_(batch))
        ):
            catalog[supplier.name, item.ean, item.article_number].append((item, supplier))

    matches = []
    seen = set()
    for row in rows:
        keys = product(*map(_csv_text_candidates, (row.supplier, row.ean, row.article)))
        candidates = [match for key in keys for match in catalog.get(key, ())]
        if len(candidates) != 1:
            raise _invalid("catalog_match", row.line)
        match = candidates[0]
        if match[0].id in seen:
            raise _invalid("duplicate", row.line)
        seen.add(match[0].id)
        matches.append(match)
    return matches


def _invalid(reason: str, line: int | None = None, *, status: int = 422) -> AppError:
    message = translate(f"session_import.{reason}")
    if line is not None:
        message = translate("imports.row_prefix", line_number=line, reason=message)
    return AppError(status, "invalid_session_import", message)
