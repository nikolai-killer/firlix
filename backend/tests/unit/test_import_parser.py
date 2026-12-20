from decimal import Decimal
from pathlib import Path

import pytest

from app.services.import_parser import parse_import_csv


HEADERS = "Artikelnummer;Artikelbezeichnung;EAN;Netto"


def test_parses_utf8_bom_semicolon_csv_and_preserves_text_and_quoted_newlines() -> None:
    source = (
        "\ufeff"
        + HEADERS
        + '\r\n0000123;"Schraube; groß\nverzinkt";0000000043210;12.50\r\n'
        + "0000124;Zweite Position;0000000043211;0.75\r\n"
    ).encode("utf-8")

    result = parse_import_csv(source)

    assert result.errors == []
    assert len(result.rows) == 2
    outcome = result.rows[0]
    assert outcome.line_number == 2
    assert outcome.valid is True
    assert outcome.errors == []
    assert outcome.item is not None
    assert outcome.item.article_number == "0000123"
    assert outcome.item.description == "Schraube; groß\nverzinkt"
    assert outcome.item.ean == "0000000043210"
    assert outcome.item.netto_price == Decimal("12.50")
    assert result.rows[1].line_number == 4
    assert result.rows[1].valid is True
    assert len(result.accepted_rows) == 2
    assert result.rejected_rows == []


def test_parses_the_supplied_utf16le_supplier_file() -> None:
    supplier_file = Path(__file__).resolve().parents[3] / "docs" / "Bullyworld.txt"

    result = parse_import_csv(supplier_file.read_bytes())

    assert result.errors == []
    assert len(result.rows) == 456
    assert all(row.valid and row.item is not None for row in result.rows)
    assert result.rows[0].item is not None
    assert result.rows[0].item.ean == "4063847112400"


def test_requires_exact_headers_but_accepts_the_required_columns_in_any_order() -> None:
    reordered = "EAN;Netto;Artikelbezeichnung;Artikelnummer\n00042;3.25;Teil;0007\n"
    parsed = parse_import_csv(reordered)

    assert parsed.errors == []
    assert parsed.rows[0].valid is True
    assert parsed.rows[0].item is not None
    assert parsed.rows[0].item.article_number == "0007"
    assert parsed.rows[0].item.ean == "00042"

    invalid_header = (
        "Artikelnummer;Artikelbezeichnung;EAN;Preis\n0007;Teil;00042;3.25\n"
    )
    rejected = parse_import_csv(invalid_header)

    assert rejected.errors
    assert len(rejected.rows) == 1
    assert rejected.rows[0].valid is False
    assert rejected.rows[0].errors


def test_localizes_malformed_csv_without_leaking_python_parser_details() -> None:
    result = parse_import_csv(f'{HEADERS}\n1;"unterminated;10;1.00')

    assert result.rows
    assert "Datenzeile 2" in result.rows[0].errors[0]
    assert "unexpected end of data" not in result.rows[0].errors[0]


def test_reports_header_only_file_without_data_rows() -> None:
    result = parse_import_csv(f"{HEADERS}\n")

    assert result.rows == []
    assert any("keine Datenzeilen" in error for error in result.errors)


def test_rejects_repeated_headers_and_reports_every_data_record() -> None:
    source = (
        "Artikelnummer;Artikelbezeichnung;EAN;EAN;Netto\n"
        "1;Teil;10;10;1.00\n"
        "2;Weiteres Teil;20;20;2.00\n"
    )

    result = parse_import_csv(source)

    assert result.errors
    assert [row.line_number for row in result.rows] == [2, 3]
    assert all(not row.valid and row.errors for row in result.rows)


def test_reports_short_and_long_rows_with_source_line_numbers() -> None:
    source = f"{HEADERS}\n1;Teil;10\n2;Zweites Teil;20;2.00;unerwartet\n"

    result = parse_import_csv(source)

    assert [row.line_number for row in result.rows] == [2, 3]
    assert all(not row.valid for row in result.rows)
    assert all(any("Spalten" in error for error in row.errors) for row in result.rows)


@pytest.mark.parametrize(
    ("row", "field"),
    [
        (";Teil;10;1.00", "Artikelnummer"),
        ("1;;10;1.00", "Artikelbezeichnung"),
        ("1;Teil;;1.00", "EAN"),
        ("1;Teil;10;", "Netto"),
    ],
)
def test_rejects_each_empty_required_field(row: str, field: str) -> None:
    result = parse_import_csv(f"{HEADERS}\n{row}\n")

    assert len(result.rows) == 1
    assert result.rows[0].valid is False
    assert any(field in error for error in result.rows[0].errors)


@pytest.mark.parametrize("price", ["-0.01", "1,25", "1e2", "NaN", "Infinity", "12.3.4"])
def test_rejects_negative_nonfinite_or_non_dot_decimal_prices(price: str) -> None:
    result = parse_import_csv(f"{HEADERS}\n1;Teil;10;{price}\n")

    assert result.rows[0].valid is False
    assert any("Netto" in error for error in result.rows[0].errors)


@pytest.mark.parametrize("price", ["0", "0.00", "12.34", ".5"])
def test_accepts_nonnegative_dot_decimal_prices_as_decimal(price: str) -> None:
    result = parse_import_csv(f"{HEADERS}\n1;Teil;10;{price}\n")

    assert result.rows[0].valid is True
    assert result.rows[0].item is not None
    assert result.rows[0].item.netto_price == Decimal(price)


def test_reports_exact_duplicate_rows_without_silently_accepting_the_repeat() -> None:
    row = "0001;Teil;00010;1.20"
    result = parse_import_csv(f"{HEADERS}\n{row}\n{row}\n")

    assert [outcome.valid for outcome in result.rows] == [True, False]
    assert any("doppelt" in error.lower() for error in result.rows[1].errors)


def test_reports_within_file_duplicate_ean_on_the_later_row() -> None:
    source = f"{HEADERS}\n1;Erstes Teil;00010;1.00\n2;Zweites Teil;00010;2.00\n"

    result = parse_import_csv(source)

    assert [outcome.valid for outcome in result.rows] == [True, False]
    assert any("EAN" in error for error in result.rows[1].errors)
    assert result.rows[1].item is not None
    assert result.rows[1].item.ean == "00010"


def test_returns_one_outcome_for_each_of_one_thousand_source_rows() -> None:
    rows = [f"{number:05d};Artikel {number};{number:013d};{number}.00" for number in range(1, 1001)]
    result = parse_import_csv(f"{HEADERS}\n" + "\n".join(rows) + "\n")

    assert len(result.rows) == 1000
    assert [outcome.line_number for outcome in result.rows] == list(range(2, 1002))
    assert all(outcome.valid and outcome.item is not None for outcome in result.rows)
