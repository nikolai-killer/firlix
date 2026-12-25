import uuid
from decimal import Decimal

import pytest

from app.core.auth import require_authenticated_operator, require_csrf
from tests.factories import make_catalog_item, make_company, make_inventory_session


@pytest.fixture
def private_api(client):
    client.app.dependency_overrides[require_authenticated_operator] = lambda: "operator"
    client.app.dependency_overrides[require_csrf] = lambda: None
    return client


def _import(client, headers, content, name="Restored count"):
    return client.post(
        "/api/v1/sessions/import",
        data={"name": name},
        files={"file": ("export.csv", content, "text/csv")},
        headers=headers,
    )


def _scan(client, headers, session_id, ean):
    response = client.post(
        f"/api/v1/sessions/{session_id}/scans",
        json={"requestId": str(uuid.uuid4()), "ean": ean},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_import_round_trips_exported_counts_and_values_without_restoring_scan_attempts(
    private_api, db_session, browser_headers
):
    original = make_inventory_session(db_session)
    supplier = make_company(db_session, name="=Spiel & Spaß")
    item = make_catalog_item(
        db_session, supplier, article_number="+001", description='Toy; "large"\nSecond line',
        ean="06042", netto_price=Decimal("1.00"),
    )
    db_session.commit()
    _scan(private_api, browser_headers, original.id, item.ean)
    item.netto_price = Decimal("2.10")
    db_session.commit()
    _scan(private_api, browser_headers, original.id, item.ean)
    _scan(private_api, browser_headers, original.id, "unknown")
    original_url = f"/api/v1/sessions/{original.id}"
    export = private_api.get(f"{original_url}/export.csv", headers=browser_headers)
    assert export.status_code == 200

    imported = _import(private_api, browser_headers, export.content, name="  Restored count  ")

    assert imported.status_code == 201, imported.text
    session = imported.json()
    assert session["id"] != str(original.id)
    assert session["name"] == "Restored count"
    assert session["totalScans"] == session["matchedScans"] == 0
    imported_url = f"/api/v1/sessions/{session['id']}"
    [row] = private_api.get(f"{imported_url}/items", headers=browser_headers).json()
    assert (row["count"], row["unitPrice"], row["summedPrice"]) == (2, "Varies", "3.10")
    assert private_api.get(f"{imported_url}/export.csv", headers=browser_headers).content == export.content
    assert private_api.get(original_url, headers=browser_headers).json()["totalScans"] == 3


def test_scans_can_be_undone_or_corrected_without_reducing_imported_starting_counts(
    private_api, db_session, browser_headers
):
    supplier = make_company(db_session, name="Supplier")
    item = make_catalog_item(
        db_session, supplier, article_number="A1", description="Toy", ean="06042", netto_price=Decimal("4.00"),
    )
    db_session.commit()
    edited = (
        "Firma;EAN-Nummer;Artikel-Nr;Bezeichnung;Preis;Anzahl;Gesamtpreis\n"
        "Supplier;06042;A1;Toy;2,50;12;30,00\n"
        ";;;;;Gesamtpreis:;30,00\n"
    ).encode("utf-16")
    imported = _import(private_api, browser_headers, edited)
    assert imported.status_code == 201, imported.text
    session_id = imported.json()["id"]
    url = f"/api/v1/sessions/{session_id}"

    first = _scan(private_api, browser_headers, session_id, item.ean)
    assert first["itemSummary"]["importedCount"] == 12
    assert first["itemSummary"]["count"] == 13
    assert first["itemSummary"]["unitPrice"] == "Varies"
    assert first["itemSummary"]["summedPrice"] == "34.00"
    second = _scan(private_api, browser_headers, session_id, item.ean)
    undone = private_api.delete(f"{url}/scans/{second['record']['id']}", headers=browser_headers)
    assert undone.status_code == 204

    def correct(quantity):
        return private_api.post(
            f"{url}/items/corrections",
            json={
                "requestId": str(uuid.uuid4()), "quantity": quantity,
                "companyName": supplier.name, "articleNumber": item.article_number, "ean": item.ean,
            },
            headers=browser_headers,
        )

    assert correct(2).status_code == 409
    assert correct(1).status_code == 204
    [row] = private_api.get(f"{url}/items", headers=browser_headers).json()
    assert (row["count"], row["unitPrice"], row["summedPrice"], row["latestScanAt"]) == (12, "2.50", "30.00", None)
    assert private_api.get(f"{url}/scans", headers=browser_headers).json() == []


def test_edited_csv_can_keep_a_variable_price_for_a_single_remaining_unit(private_api, browser_headers):
    csv = (
        "Firma;EAN-Nummer;Artikel-Nr;Bezeichnung;Preis;Anzahl;Gesamtpreis\r\n"
        "Supplier;00042;A1;Toy;Varies;1;2.50\r\n;;;;;Gesamtpreis:;2.50\r\n"
    ).encode("utf-8-sig")

    imported = _import(private_api, browser_headers, csv)

    assert imported.status_code == 201, imported.text
    session_id = imported.json()["id"]
    export = private_api.get(f"/api/v1/sessions/{session_id}/export.csv", headers=browser_headers)
    assert b"Supplier;00042;A1;Toy;Varies;1;2.50\r\n" in export.content


def test_imported_starting_counts_survive_later_catalog_deletion(private_api, db_session, browser_headers):
    db_session.connection().exec_driver_sql("PRAGMA foreign_keys=ON")
    supplier = make_company(db_session, name="Supplier")
    item = make_catalog_item(db_session, supplier, article_number="A1", ean="00042")
    db_session.commit()
    csv = (
        "Firma;EAN-Nummer;Artikel-Nr;Bezeichnung;Preis;Anzahl;Gesamtpreis\r\n"
        "Supplier;00042;A1;Toy;2.50;1;2.50\r\n;;;;;Gesamtpreis:;2.50\r\n"
    ).encode("utf-8-sig")
    imported = _import(private_api, browser_headers, csv)
    assert imported.status_code == 201, imported.text
    session_id = imported.json()["id"]
    url = f"/api/v1/sessions/{session_id}/export.csv"
    before = private_api.get(url, headers=browser_headers).content

    deleted = private_api.delete(f"/api/v1/items/{item.id}", headers=browser_headers)
    assert deleted.status_code == 204, deleted.text

    assert private_api.get(url, headers=browser_headers).content == before
    assert _import(private_api, browser_headers, csv).status_code == 201


def test_legacy_csv_combines_duplicate_rows_without_needing_the_catalog(private_api, browser_headers):
    csv = (
        "Firma;EAN-Nummer;Artikel-Nr;Bezeichnung;Preis;Anzahl;Gesamtpreis\n"
        "'=Supplier;00042;A1;Original;2.50;2;5.00\n"
        "'=Supplier;00042;A1;Renamed;3.00;1;3.00\n"
        ";;;;;Gesamtpreis:;8.00\n"
    ).encode()
    imported = _import(private_api, browser_headers, csv)
    assert imported.status_code == 201, imported.text
    [row] = private_api.get(f"/api/v1/sessions/{imported.json()['id']}/items", headers=browser_headers).json()
    assert (row["companyName"], row["ean"], row["description"]) == ("=Supplier", "00042", "Original")
    assert (row["count"], row["unitPrice"], row["summedPrice"]) == (3, "Varies", "8.00")


@pytest.mark.parametrize("article", ["=ABC", "'=ABC", "''=ABC", "'ABC"])
def test_export_round_trips_literal_apostrophes_without_catalog(private_api, db_session, browser_headers, article):
    original = make_inventory_session(db_session)
    supplier = make_company(db_session, name="Supplier")
    item = make_catalog_item(db_session, supplier, article_number=article, ean="06042")
    db_session.commit()
    _scan(private_api, browser_headers, original.id, item.ean)
    export = private_api.get(f"/api/v1/sessions/{original.id}/export.csv", headers=browser_headers)
    assert private_api.delete(f"/api/v1/companies/{supplier.id}", headers=browser_headers).status_code == 204

    imported = _import(private_api, browser_headers, export.content)
    assert imported.status_code == 201, imported.text
    [row] = private_api.get(f"/api/v1/sessions/{imported.json()['id']}/items", headers=browser_headers).json()
    assert row["articleNumber"] == article


def test_blank_csv_explains_that_there_are_no_items_to_import(private_api, browser_headers):
    response = _import(private_api, browser_headers, b"")

    assert response.status_code == 422
    assert "keine Artikel zum Importieren" in response.json()["message"]


def test_oversized_utf16_csv_reports_the_file_limit_before_decoding(private_api, browser_headers):
    # Reading only the first limit + 1 bytes produces an odd-length UTF-16 buffer.
    csv = ("y" * (5 * 1024 * 1024 // 2)).encode("utf-16")
    response = _import(private_api, browser_headers, csv)

    assert response.status_code == 413
    assert "5 MB" in response.json()["message"]


@pytest.mark.parametrize(
    ("rows", "total", "error"),
    [
        ("", "0.00", "Create a new session instead"),
        ("Supplier;00042;A1;Toy;2.50;4;7.50\n", "7.50", "Line 2: The total price"),
        ("Supplier;00042;A1;Toy;2.50;4;10.00\n", "7.50", "Line 3: The total price"),
        ("Supplier;;A1;Toy;2.50;4;10.00\n", "10.00", "Line 2: The CSV row"),
        ("Supplier;00042;A1;Toy;0;9223372036854775807;0\nSupplier;00042;A1;Toy;0;1;0\n", "0", "Line 3: The quantity"),
        ("Supplier;00042;A1;Toy;1;NaN;1\n", "1.00", "Line 2: The quantity"),
    ],
)
def test_invalid_csv_does_not_create_a_session(private_api, db_session, browser_headers, rows, total, error):
    supplier = make_company(db_session, name="Supplier")
    make_catalog_item(db_session, supplier, article_number="A1", ean="00042")
    db_session.commit()
    csv = f"Firma;EAN-Nummer;Artikel-Nr;Bezeichnung;Preis;Anzahl;Gesamtpreis\n{rows};;;;;Gesamtpreis:;{total}\n"

    rejected = _import(private_api, {**browser_headers, "Accept-Language": "en"}, csv.encode())

    assert rejected.status_code == 422, rejected.text
    assert error in rejected.json()["message"]
    assert private_api.get("/api/v1/sessions", headers=browser_headers).json() == []
