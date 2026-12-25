import csv
from decimal import Decimal
import io
import uuid

import pytest

from app.core.auth import require_authenticated_operator, require_csrf
from tests.factories import make_catalog_item, make_company, make_inventory_session


@pytest.fixture
def workspace(client, db_session, browser_headers):
    client.app.dependency_overrides[require_authenticated_operator] = lambda: "operator"
    client.app.dependency_overrides[require_csrf] = lambda: None
    session = make_inventory_session(db_session)
    supplier = make_company(db_session, discount_percent=Decimal("10"))
    item = make_catalog_item(db_session, supplier, description="Atlas", ean="05001")
    make_catalog_item(db_session, supplier, article_number="B-2", ean="00105")
    db_session.commit()
    path = f"/api/v1/sessions/{session.id}"
    scanner_id = str(uuid.uuid4())

    def submit(ean, target=None, *, scanner=scanner_id, request_id=None):
        return client.post(f"{path}/scans", headers=browser_headers, json={
            "requestId": request_id or str(uuid.uuid4()), "ean": ean, "scannerId": scanner, "targetScanId": target,
        })

    def scan(*args, **kwargs):
        response = submit(*args, **kwargs)
        assert response.status_code == 200, response.text
        return response.json()

    def read(suffix=""):
        response = client.get(f"{path}{suffix}", headers=browser_headers)
        assert response.status_code == 200, response.text
        return response.json()

    def undo(record):
        assert client.delete(f"{path}/scans/{record['id']}", headers=browser_headers).status_code == 204

    def correct(quantity, request_id=None):
        return client.post(f"{path}/items/corrections", headers=browser_headers, json={
            "requestId": request_id or str(uuid.uuid4()), "quantity": quantity,
            "companyName": supplier.name, "articleNumber": item.article_number, "ean": item.ean,
        })

    return path, item, scan, submit, read, undo, correct


def test_reserved_barcodes_set_then_add_to_one_scan_and_keep_its_frozen_price(
    workspace, db_session, client, browser_headers,
):
    path, item, scan, submit, read, undo, _ = workspace
    assert scan("00105")["record"]["status"] == "quantity_no_item"  # A catalog collision is still a quantity.
    scan(item.ean)
    target = scan(item.ean)["record"]["id"]
    item.netto_price = Decimal("20.00")
    db_session.commit()

    zero = scan("9", target)
    assert (zero["record"]["status"], zero["record"]["quantity"]) == ("quantity_zero", 0)
    assert "itemSummary" not in zero
    set_result = scan(" 00105 ", target)
    record = set_result["record"]
    assert (record["status"], record["quantity"], record["quantityAfterScan"]) == ("quantity_set", 10, 10)
    assert (record["description"], record["unitPrice"]) == ("Atlas", "9.00")
    assert set_result["itemSummary"]["count"] == 11
    max_result = scan("5000", target)
    assert max_result["record"]["quantityAfterScan"] == 510
    add = scan("50", target)
    assert (add["record"]["status"], add["record"]["quantityAfterScan"]) == ("quantity_added", 515)
    assert scan("50", target, request_id=add["record"]["requestId"])["record"] == add["record"]
    assert read()["totalScans"] == 7
    assert read()["matchedScans"] == 2
    [summary] = read("/items")
    assert (summary["count"], summary["summedPrice"]) == (516, "4644.00")

    export = client.get(f"{path}/export.csv", headers={**browser_headers, "Accept-Language": "en"})
    rows = list(csv.reader(io.StringIO(export.content.decode("utf-8-sig")), delimiter=";"))
    assert rows[0] == ["Firma", "EAN-Nummer", "Artikel-Nr", "Bezeichnung", "Preis", "Anzahl", "Gesamtpreis"]
    assert rows[1][4:] == ["9.00", "516", "4644.00"]
    undo(add["record"])
    assert submit("50", target, request_id=add["record"]["requestId"]).status_code == 204
    undo(max_result["record"])
    assert read("/items")[0]["count"] == 11
    undo(record)
    assert read("/items")[0]["count"] == 2
    assert scan("50", target)["record"]["status"] == "quantity_set"


def test_quantity_target_stays_in_its_scanner_and_only_undo_reopens_an_older_lookup(workspace):
    _, item, scan, _, read, undo, correct = workspace
    first = scan(item.ean)["record"]["id"]
    other_scanner = str(uuid.uuid4())
    other = scan(item.ean, scanner=other_scanner)["record"]["id"]
    wrong = scan("100", first, scanner=other_scanner)["record"]
    assert wrong["status"] == "quantity_no_item"
    assert scan("20", other, scanner=other_scanner)["record"]["status"] == "quantity_set"
    assert scan("100", first)["record"]["status"] == "quantity_set"
    unmatched = scan("5001")  # Exact lookup: '5001' is not the catalog's '05001'.
    assert unmatched["record"]["status"] == "not_found"
    rejected = scan("50", first)["record"]
    assert rejected["status"] == "quantity_no_item"
    undo(rejected)
    undo(unmatched["record"])
    assert scan("50", first)["record"]["quantityAfterScan"] == 15
    latest = scan(item.ean)["record"]["id"]
    assert correct(1).status_code == 204  # Removes the newest match, not the latest quantity event.
    assert scan("100", latest)["record"]["status"] == "quantity_no_item"
    assert read("/items")[0]["count"] == 17
    assert scan("100", scanner=str(uuid.uuid4()))["record"]["status"] == "quantity_no_item"


def test_correction_consumes_newest_units_without_double_subtracting_on_undo(workspace):
    _, item, scan, submit, read, undo, correct = workspace
    older = scan(item.ean)["record"]["id"]
    assert scan("10", older)["record"]["status"] == "quantity_set"  # Inclusive 1 still starts the sequence.
    assert scan("20", older)["record"]["quantityAfterScan"] == 3
    target = scan(item.ean)["record"]["id"]
    setting = scan("100", target)["record"]
    addition = scan("50", target)["record"]
    assert (setting["quantityTargetId"], setting["quantityContribution"]) == (target, 9)
    assert (addition["quantityTargetId"], addition["quantityContribution"]) == (target, 5)
    assert read("/items")[0]["count"] == 18

    assert correct(19).status_code == 409
    assert read("/items")[0]["count"] == 18
    correction_id = str(uuid.uuid4())
    assert correct(3, correction_id).status_code == 204
    assert correct(3, correction_id).status_code == 204
    assert read("/items")[0]["count"] == 15
    assert read("/scans")[0] == {**addition, "quantityContribution": 2}
    undo(addition)
    assert read("/items")[0]["count"] == 13
    assert correct(10).status_code == 204
    assert read("/items")[0]["count"] == 3
    history = read("/scans")
    assert len(history) == 3
    assert {row["id"] for row in history}.isdisjoint({target, setting["id"], addition["id"]})
    assert submit("100", target, request_id=setting["requestId"]).status_code == 204
    assert read("/items")[0]["count"] == 3
