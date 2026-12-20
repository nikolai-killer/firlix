import csv
import io
import re
from collections import Counter
from decimal import Decimal, InvalidOperation
from typing import TypeAlias

from app.core.localization import translate
from app.schemas.imports import ImportParseResult, ImportRow, ImportRowOutcome


_REQUIRED_HEADERS = (
    "Artikelnummer",
    "Artikelbezeichnung",
    "EAN",
    "Netto",
)
# Exponents, decimal commas, signs, and non-finite Decimal spellings are not
# part of the supplier's decimal-dot price format.
_DOT_DECIMAL = re.compile(r"(?:\d+(?:\.\d*)?|\.\d+)\Z")
_CSVSource: TypeAlias = str | bytes


def parse_import_csv(source: _CSVSource) -> ImportParseResult:
    """Parse a semicolon-delimited catalog file into ordered row outcomes.

    Byte input is decoded as UTF-8 (optional BOM) or BOM-marked UTF-16, which
    also accepts the supplied supplier export. CSV quoting and embedded
    newlines are handled by :mod:`csv`; line numbers refer to the physical
    source line where each data record begins.
    """

    if isinstance(source, bytes):
        try:
            text = source.decode("utf-8-sig")
        except UnicodeDecodeError:
            if source.startswith((b"\xff\xfe", b"\xfe\xff")):
                try:
                    text = source.decode("utf-16")
                except UnicodeDecodeError:
                    return ImportParseResult(errors=[translate("imports.invalid_unicode")])
            else:
                return ImportParseResult(errors=[translate("imports.bad_encoding")])
    else:
        text = source

    if not isinstance(text, str):
        raise TypeError("source must be str or bytes")
    if text.startswith("\ufeff"):
        text = text[1:]

    reader = csv.reader(io.StringIO(text, newline=""), delimiter=";", strict=True)
    try:
        headers = next(reader)
    except StopIteration:
        return ImportParseResult(errors=[translate("imports.headers_blank")])
    except csv.Error:
        return ImportParseResult(errors=[translate("imports.header_invalid_csv")])

    file_errors = _validate_headers(headers)
    header_indexes = {header: index for index, header in enumerate(headers)}
    rows: list[ImportRowOutcome] = []
    seen_rows: dict[tuple[str, str, str, Decimal], int] = {}
    seen_eans: dict[str, int] = {}

    while True:
        line_number = reader.line_num + 1
        try:
            record = next(reader)
        except StopIteration:
            break
        except csv.Error:
            line_number = max(line_number, reader.line_num)
            rows.append(
                ImportRowOutcome(
                    line_number=line_number,
                    valid=False,
                    errors=[translate("imports.invalid_csv", line_number=line_number)],
                )
            )
            continue

        if file_errors:
            rows.append(
                ImportRowOutcome(
                    line_number=line_number,
                    valid=False,
                    errors=list(file_errors),
                )
            )
            continue

        if len(record) != len(_REQUIRED_HEADERS):
            rows.append(
                ImportRowOutcome(
                    line_number=line_number,
                    valid=False,
                    errors=[
                        translate("imports.invalid_column_count", count=len(record))
                    ],
                )
            )
            continue

        raw_values = {
            header: record[index]
            for header, index in header_indexes.items()
            if header in _REQUIRED_HEADERS
        }
        values = {header: raw_values[header].strip() for header in _REQUIRED_HEADERS}
        row_errors = [
            translate("imports.field_blank", header=header)
            for header in _REQUIRED_HEADERS
            if not values[header]
        ]

        price: Decimal | None = None
        price_text = values["Netto"]
        if price_text:
            if not _DOT_DECIMAL.fullmatch(price_text):
                row_errors.append(translate("imports.netto_invalid"))
            else:
                try:
                    price = Decimal(price_text)
                except InvalidOperation:
                    row_errors.append(translate("imports.netto_parse_error"))
                else:
                    if not price.is_finite() or price < 0:
                        row_errors.append(translate("imports.netto_nonfinite"))
                        price = None

        item: ImportRow | None = None
        if not row_errors and price is not None:
            item = ImportRow(
                article_number=values["Artikelnummer"],
                description=values["Artikelbezeichnung"],
                ean=values["EAN"],
                netto_price=price,
            )
            row_key = (
                item.article_number,
                item.description,
                item.ean,
                item.netto_price,
            )
            if row_key in seen_rows:
                row_errors.append(
                    translate("imports.duplicate_row", line_number=seen_rows[row_key])
                )
            else:
                seen_rows[row_key] = line_number

            if item.ean in seen_eans:
                row_errors.append(
                    translate("imports.duplicate_ean_row", line_number=seen_eans[item.ean])
                )
            else:
                seen_eans[item.ean] = line_number

        rows.append(
            ImportRowOutcome(
                line_number=line_number,
                item=item,
                raw_values=raw_values,
                valid=not row_errors,
                errors=row_errors,
            )
        )

    if not rows and not file_errors:
        file_errors.append(translate("imports.no_data_rows"))

    return ImportParseResult(rows=rows, errors=file_errors)


def _validate_headers(headers: list[str]) -> list[str]:
    errors: list[str] = []
    counts = Counter(headers)
    missing = [header for header in _REQUIRED_HEADERS if counts[header] == 0]
    repeated = [header for header, count in counts.items() if count > 1]
    unexpected = [header for header in headers if header not in _REQUIRED_HEADERS]

    if missing:
        errors.append(translate("imports.header_missing", columns=", ".join(missing)))
    if repeated:
        errors.append(translate("imports.header_repeated", columns=", ".join(repeated)))
    if unexpected:
        errors.append(translate("imports.header_unexpected", columns=", ".join(unexpected)))
    return errors
