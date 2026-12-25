import csv
import io
import uuid
from decimal import Decimal

import pytest

from app.models import CatalogItem
from tests.factories import make_catalog_item, make_company, make_inventory_session, make_scan


@pytest.fixture(autouse=True)
def use_generated_test_password_hash(monkeypatch):
    # The static startup hash otherwise overrides the test fixture's generated hash.
    monkeypatch.delenv("OPERATOR_PASSWORD_HASH", raising=False)


@pytest.fixture
def csrf_headers(client, browser_headers):
    login = client.post(
        "/api/v1/auth/login",
        json={"username": "operator", "password": "test-password"},
        headers=browser_headers,
    )
    assert login.status_code == 200, login.text
    return {**browser_headers, "X-CSRF-Token": login.json()["csrfToken"]}


def test_correction_removes_newest_matches_once_and_updates_history_totals_and_export(
    client, db_session, csrf_headers,
):
    session = make_inventory_session(db_session)
    other_session = make_inventory_session(db_session, name="Other count")
    supplier = make_company(db_session)
    item = make_catalog_item(db_session, supplier, description="Atlas")
    other_item = make_catalog_item(db_session, supplier, article_number="B-1", ean="6002", description="Book")
    ambiguous = make_scan(db_session, session, ean=item.ean, status="ambiguous")
    db_session.commit()
    path = f"/api/v1/sessions/{session.id}"
    correction_url = f"{path}/items/corrections"
    target = {"companyName": supplier.name, "articleNumber": item.article_number, "ean": item.ean}

    def scan(url, ean):
        response = client.post(f"{url}/scans", json={"requestId": str(uuid.uuid4()), "ean": ean}, headers=csrf_headers)
        assert response.status_code == 200, response.text
        return response.json()["record"]

    def correct(quantity):
        return client.post(correction_url, json={**target, "requestId": str(uuid.uuid4()), "quantity": quantity}, headers=csrf_headers)

    def history(url):
        return client.get(f"{url}/scans", headers=csrf_headers).json()

    def exported_rows():
        response = client.get(f"{path}/export.csv", headers={**csrf_headers, "Accept-Language": "en"})
        assert response.status_code == 200, response.text
        return list(csv.reader(io.StringIO(response.content.decode("utf-8-sig")), delimiter=";"))

    first = scan(path, item.ean)
    item.netto_price = Decimal("12.00")
    db_session.commit()
    second = scan(path, item.ean)
    other = scan(path, other_item.ean)
    unmatched = scan(path, "6003")
    item.netto_price = Decimal("15.00")
    db_session.commit()
    newest = scan(path, item.ean)
    other_path = f"/api/v1/sessions/{other_session.id}"
    external = scan(other_path, item.ean)

    payload = {**target, "requestId": str(uuid.uuid4()), "quantity": 1}
    assert client.post(correction_url, json=payload, headers=csrf_headers).status_code == 204
    assert client.post(correction_url, json=payload, headers=csrf_headers).status_code == 204
    for changed in ({"quantity": 2}, {"articleNumber": other_item.article_number, "ean": other_item.ean}):
        conflict = client.post(correction_url, json={**payload, **changed}, headers=csrf_headers)
        assert (conflict.status_code, conflict.json()["code"]) == (409, "count_correction_request_conflict")
    retry = client.post(f"{path}/scans", json={"requestId": newest["requestId"], "ean": item.ean}, headers=csrf_headers)
    assert retry.status_code == 204
    stale_undo = client.delete(f"{path}/scans/{newest['id']}", headers=csrf_headers)
    assert (stale_undo.status_code, stale_undo.json()["code"]) == (409, "scan_undo_stale")

    assert {row["id"] for row in history(path)} == {
        first["id"], second["id"], other["id"], unmatched["id"], str(ambiguous.id),
    }
    assert [row["id"] for row in history(other_path)] == [external["id"]]
    summary = client.get(f"{path}/items", headers=csrf_headers).json()
    assert [(row["articleNumber"], row["count"], row["summedPrice"]) for row in summary] == [
        (item.article_number, 2, "22.00"), (other_item.article_number, 1, "10.00"),
    ]
    details = client.get(path, headers=csrf_headers).json()
    assert (details["totalScans"], details["matchedScans"]) == (5, 3)
    rows = exported_rows()
    assert rows[0] == ["Firma", "EAN-Nummer", "Artikel-Nr", "Bezeichnung", "Preis", "Anzahl", "Gesamtpreis"]
    assert rows[1][3:] == ["Atlas", "Varies", "2", "22.00"]
    assert rows[-1][-1] == "32.00"

    stale = correct(3)
    assert (stale.status_code, stale.json()["code"]) == (409, "count_correction_stale")
    assert len(history(path)) == 5
    assert correct(2).status_code == 204
    assert [row["articleNumber"] for row in client.get(f"{path}/items", headers=csrf_headers).json()] == [other_item.article_number]
    assert [row[3] for row in exported_rows()[1:-1]] == ["Book"]
    db_session.expire_all()
    assert db_session.get(CatalogItem, item.id) is not None


def test_correction_requires_authentication_csrf_and_a_positive_integer(client, db_session, browser_headers):
    session = make_inventory_session(db_session)
    db_session.commit()
    url = f"/api/v1/sessions/{session.id}/items/corrections"
    payload = {"requestId": str(uuid.uuid4()), "quantity": 1, "companyName": "Supplier", "articleNumber": "A1", "ean": "6001"}
    assert client.post(url, json=payload, headers=browser_headers).status_code == 401
    login = client.post(
        "/api/v1/auth/login",
        json={"username": "operator", "password": "test-password"},
        headers=browser_headers,
    )
    assert login.status_code == 200, login.text
    assert client.post(url, json=payload, headers=browser_headers).status_code == 403
    headers = {**browser_headers, "X-CSRF-Token": login.json()["csrfToken"]}
    for quantity in (0, -1, 1.5, True, "1", 2**63):
        invalid = client.post(url, json={**payload, "quantity": quantity}, headers=headers)
        assert (invalid.status_code, invalid.json()["code"]) == (422, "validation_error")
    german = client.post(url, json=payload, headers=headers)
    english = client.post(url, json=payload, headers={**headers, "Accept-Language": "en"})
    assert german.status_code == english.status_code == 409
    assert german.json()["message"] == "Für diesen Artikel können nicht mehr genügend Stück entfernt werden. Es wurde keine Menge entfernt."
    assert english.json()["message"] == "There are no longer enough removable units for this item. No units were removed."
