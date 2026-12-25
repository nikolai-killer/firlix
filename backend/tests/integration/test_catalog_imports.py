from datetime import datetime
from decimal import Decimal
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import event, select
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm import sessionmaker

from app.core.auth import require_authenticated_operator, require_csrf
from app.models import CatalogItem, Company, ScanRecord
from tests.factories import make_catalog_item, make_company, make_inventory_session, make_scan


@pytest.fixture
def catalog_api(client):
    from app.api.v1.company_routes import router as company_router
    from app.api.v1.import_routes import router as import_router
    from app.api.v1.item_routes import router as item_router
    from app.api.v1.item_summary_routes import router as item_summary_router
    from app.api.v1.scan_routes import router as scan_router

    for router in (company_router, item_router, item_summary_router, import_router, scan_router):
        for route in router.routes:
            path = f"/api/v1{route.path}"
            if not any(getattr(existing, "path", None) == path for existing in client.app.routes):
                client.app.include_router(router, prefix="/api/v1")
                break

    client.app.dependency_overrides[require_authenticated_operator] = lambda: "operator"
    client.app.dependency_overrides[require_csrf] = lambda: None
    return client


def _mutation_headers(browser_headers):
    return {**browser_headers, "X-CSRF-Token": "test-csrf-token"}


def _create_company(api, browser_headers, *, name="Supplier", discount="0", priority=None):
    payload = {"name": name, "discountPercent": discount}
    if priority is not None:
        payload["priority"] = priority
    return api.post(
        "/api/v1/companies",
        json=payload,
        headers=_mutation_headers(browser_headers),
    )


def test_company_and_item_crud_validates_terms_and_preserves_strings(
    catalog_api, browser_headers
):
    api = catalog_api
    invalid_company = _create_company(api, browser_headers, name="  ")
    invalid_discount = _create_company(api, browser_headers, discount="100.01")
    nonfinite_priority = _create_company(api, browser_headers, priority="NaN")

    assert invalid_company.status_code == 422
    assert invalid_discount.status_code == 422
    assert nonfinite_priority.status_code == 422
    for invalid_priority in ("0", "-1", "1.234"):
        response = _create_company(api, browser_headers, priority=invalid_priority)
        assert response.status_code == 422
    assert _create_company(api, browser_headers, priority="0.29").status_code == 201

    created_company = _create_company(
        api, browser_headers, name="  ACME  ", discount="12.5", priority="0.30"
    )
    assert created_company.status_code == 201
    company = created_company.json()
    assert company["name"] == "ACME"
    assert company["discountPercent"] == "12.50"
    assert company["priority"] == "0.3000"
    assert datetime.fromisoformat(company["createdAt"]).tzinfo is not None
    assert datetime.fromisoformat(company["updatedAt"]).tzinfo is not None

    implicit_priority = _create_company(api, browser_headers, name="Defaulted supplier")
    assert implicit_priority.status_code == 201
    assert implicit_priority.json()["priority"] == "1.0000"

    next_implicit_priority = _create_company(api, browser_headers, name="Second defaulted supplier")
    assert next_implicit_priority.status_code == 201
    assert next_implicit_priority.json()["priority"] == "2.0000"

    created_item = api.post(
        f"/api/v1/companies/{company['id']}/items",
        json={
            "articleNumber": "0000123",
            "description": "Part",
            "ean": "0000000043210",
            "nettoPrice": "12.30",
        },
        headers=_mutation_headers(browser_headers),
    )
    assert created_item.status_code == 201
    item = created_item.json()
    assert item["articleNumber"] == "0000123"
    assert item["ean"] == "0000000043210"
    assert item["nettoPrice"] == "12.30"
    assert datetime.fromisoformat(item["createdAt"]).tzinfo is not None
    assert datetime.fromisoformat(item["updatedAt"]).tzinfo is not None

    for field, value in (
        ("articleNumber", "  "),
        ("description", ""),
        ("ean", "  "),
        ("nettoPrice", "-0.01"),
    ):
        bad_item = api.post(
            f"/api/v1/companies/{company['id']}/items",
            json={
                "articleNumber": "A-2",
                "description": "A part",
                "ean": "0000000043211",
                "nettoPrice": "1.00",
                field: value,
            },
            headers=_mutation_headers(browser_headers),
        )
        assert bad_item.status_code == 422

    listed_companies = api.get("/api/v1/companies", headers=browser_headers)
    listed_items = api.get(
        f"/api/v1/companies/{company['id']}/items", headers=browser_headers
    )
    assert listed_companies.status_code == 200
    assert [row["name"] for row in listed_companies.json()] == ["Supplier", "ACME", "Defaulted supplier", "Second defaulted supplier"]
    assert next(row["itemCount"] for row in listed_companies.json() if row["id"] == company["id"]) == 1
    assert [row["id"] for row in listed_items.json()] == [item["id"]]


def test_company_and_item_updates_report_uniqueness_conflicts(catalog_api, browser_headers):
    api = catalog_api
    first = _create_company(api, browser_headers, name="First", priority="1").json()
    second = _create_company(api, browser_headers, name="Second", priority="2").json()

    def add_item(company_id, article, ean):
        return api.post(
            f"/api/v1/companies/{company_id}/items",
            json={
                "articleNumber": article,
                "description": article,
                "ean": ean,
                "nettoPrice": "1.00",
            },
            headers=_mutation_headers(browser_headers),
        )

    original = add_item(first["id"], "0001", "00001")
    assert original.status_code == 201
    assert add_item(first["id"], "0001", "00002").status_code == 409
    assert add_item(first["id"], "0002", "00001").status_code == 409
    # EAN uniqueness is scoped to a company, not global.
    assert add_item(second["id"], "0001", "00001").status_code == 201

    duplicate_priority = _create_company(api, browser_headers, name="Third", priority="1")
    assert duplicate_priority.status_code == 409

    patch_company = api.patch(
        f"/api/v1/companies/{first['id']}",
        json={"discountPercent": "100", "priority": "0.5"},
        headers=_mutation_headers(browser_headers),
    )
    assert patch_company.status_code == 200
    assert patch_company.json()["discountPercent"] == "100.00"
    assert patch_company.json()["priority"] == "0.5000"

    duplicate_patch = api.patch(
        f"/api/v1/companies/{second['id']}",
        json={"priority": "0.5"},
        headers=_mutation_headers(browser_headers),
    )
    assert duplicate_patch.status_code == 409

    patch_item = api.patch(
        f"/api/v1/items/{original.json()['id']}",
        json={"description": "Updated", "nettoPrice": "0"},
        headers=_mutation_headers(browser_headers),
    )
    assert patch_item.status_code == 200
    assert patch_item.json()["description"] == "Updated"
    assert patch_item.json()["nettoPrice"] == "0.00"


def test_duplicate_ean_count_groups_live_items_by_exact_ean(catalog_api, browser_headers, db_session):
    url = "/api/v1/catalog/duplicate-ean-count"
    assert catalog_api.get(url, headers=browser_headers).json() == {"duplicateEanCount": 0}

    first = make_company(db_session, name="First", priority=Decimal("1"))
    second = make_company(db_session, name="Second", priority=Decimal("2"))
    third = make_company(db_session, name="Third", priority=Decimal("3"))
    for company in (first, second, third):
        make_catalog_item(db_session, company, ean="0001")
    for company in (first, second):
        make_catalog_item(db_session, company, article_number="B", ean="0002")
    make_catalog_item(db_session, third, article_number="B", ean="1")
    db_session.commit()

    assert catalog_api.get(url, headers=browser_headers).json() == {"duplicateEanCount": 2}
    cleared = catalog_api.delete(
        f"/api/v1/companies/{second.id}/items", headers=_mutation_headers(browser_headers),
    )
    assert cleared.status_code == 204
    assert catalog_api.get(url, headers=browser_headers).json() == {"duplicateEanCount": 1}


def test_item_delete_removes_item_but_keeps_inventory_history(
    catalog_api, browser_headers, db_session
):
    api = catalog_api
    company = make_company(db_session, name="History supplier", discount_percent=Decimal("5"))
    item = make_catalog_item(
        db_session,
        company,
        article_number="0007",
        description="Historical item",
        ean="0000006042",
        netto_price=Decimal("8.00"),
    )
    remaining_item = make_catalog_item(
        db_session,
        company,
        article_number="0008",
        description="Remaining item",
        ean="0000000099",
        netto_price=Decimal("5.00"),
    )
    inventory_session = make_inventory_session(db_session)
    matched_scan = make_scan(
        db_session,
        inventory_session,
        item=item,
        status="matched",
        unit_price=Decimal("7.60"),
    )
    remaining_scan = make_scan(
        db_session,
        inventory_session,
        item=remaining_item,
        status="matched",
        unit_price=Decimal("4.75"),
    )
    unmatched_scan = make_scan(db_session, inventory_session, status="not_found")
    ambiguous_scan = make_scan(db_session, inventory_session, status="ambiguous")
    item_id = item.id
    matched_scan_id = matched_scan.id
    remaining_scan_id = remaining_scan.id
    unmatched_scan_id = unmatched_scan.id
    ambiguous_scan_id = ambiguous_scan.id
    db_session.commit()

    summary_before_delete = api.get(
        f"/api/v1/sessions/{inventory_session.id}/items",
        headers=browser_headers,
    )
    assert summary_before_delete.status_code == 200
    assert [row["description"] for row in summary_before_delete.json()] == ["Historical item", "Remaining item"]
    export_url = f"/api/v1/sessions/{inventory_session.id}/export.csv"
    export_before_delete = api.get(export_url, headers=browser_headers)
    assert export_before_delete.status_code == 200

    deleted_item = api.delete(
        f"/api/v1/items/{item.id}", headers=_mutation_headers(browser_headers)
    )
    assert deleted_item.status_code == 204
    assert deleted_item.content == b""

    active_items = api.get(
        f"/api/v1/companies/{company.id}/items", headers=browser_headers
    )
    assert active_items.status_code == 200
    assert [row["description"] for row in active_items.json()] == ["Remaining item"]

    scan_after_delete = api.post(
        f"/api/v1/sessions/{inventory_session.id}/scans",
        json={"requestId": str(uuid.uuid4()), "ean": item.ean},
        headers=_mutation_headers(browser_headers),
    )
    assert scan_after_delete.status_code == 200
    assert scan_after_delete.json()["record"]["status"] == "not_found"

    db_session.expire_all()
    assert db_session.scalar(select(CatalogItem.id).where(CatalogItem.id == item_id)) is None
    assert db_session.get(ScanRecord, matched_scan_id) is not None
    assert db_session.scalar(select(ScanRecord.id).where(ScanRecord.id == remaining_scan_id)) == remaining_scan_id
    assert db_session.scalar(select(ScanRecord.id).where(ScanRecord.id == unmatched_scan_id)) == unmatched_scan_id
    assert db_session.scalar(select(ScanRecord.id).where(ScanRecord.id == ambiguous_scan_id)) == ambiguous_scan_id

    summary_response = api.get(
        f"/api/v1/sessions/{inventory_session.id}/items", headers=browser_headers
    )
    export_response = api.get(export_url, headers=browser_headers)
    activity_response = api.get(
        f"/api/v1/sessions/{inventory_session.id}/scans", headers=browser_headers
    )

    assert summary_response.status_code == 200
    assert summary_response.json() == summary_before_delete.json()
    assert export_response.status_code == 200
    assert export_response.content == export_before_delete.content
    statuses = [entry["status"] for entry in activity_response.json()]
    assert statuses.count("matched") == 2
    assert statuses.count("not_found") == 2
    assert statuses.count("ambiguous") == 1
    assert statuses[0] == "not_found"


@pytest.mark.parametrize("keep_supplier", [True, False], ids=["clear-items", "delete-supplier"])
def test_removing_a_suppliers_catalog_keeps_inventory_history(
    catalog_api, browser_headers, db_session, keep_supplier,
):
    api = catalog_api
    company = make_company(db_session, name="Deleted supplier")
    deleted_items = [
        make_catalog_item(
            db_session,
            company,
            article_number=f"A-{index}",
            description=f"Deleted item {index}",
            ean=f"00000000000{index}",
        )
        for index in (1, 2)
    ]
    remaining_company = make_company(db_session, name="Remaining supplier", priority=Decimal("2"))
    remaining_item = make_catalog_item(
        db_session,
        remaining_company,
        description="Remaining item",
        ean="0000000000999",
    )
    inventory_session = make_inventory_session(db_session)
    deleted_scans = [
        make_scan(
            db_session,
            inventory_session,
            item=item,
            status="matched",
            unit_price=Decimal("8.00"),
        )
        for item in deleted_items
    ]
    remaining_scan = make_scan(
        db_session,
        inventory_session,
        item=remaining_item,
        status="matched",
        unit_price=Decimal("10.00"),
    )
    not_found_scan = make_scan(db_session, inventory_session, status="not_found")
    ambiguous_scan = make_scan(db_session, inventory_session, status="ambiguous")
    company_id = company.id
    deleted_item_ids = [item.id for item in deleted_items]
    deleted_scan_ids = [scan.id for scan in deleted_scans]
    remaining_item_id = remaining_item.id
    remaining_scan_id = remaining_scan.id
    not_found_scan_id = not_found_scan.id
    ambiguous_scan_id = ambiguous_scan.id
    db_session.commit()

    summary_before_delete = api.get(
        f"/api/v1/sessions/{inventory_session.id}/items",
        headers=browser_headers,
    )
    assert summary_before_delete.status_code == 200
    assert {row["description"] for row in summary_before_delete.json()} == {
        "Deleted item 1",
        "Deleted item 2",
        "Remaining item",
    }

    session_url = f"/api/v1/sessions/{inventory_session.id}"
    export_before_delete = api.get(f"{session_url}/export.csv", headers=browser_headers)
    history_before_delete = api.get(f"{session_url}/scans", headers=browser_headers)
    session_before_delete = api.get(session_url, headers=browser_headers)
    assert export_before_delete.status_code == history_before_delete.status_code == session_before_delete.status_code == 200

    endpoint = f"/api/v1/companies/{company_id}"
    if keep_supplier:
        endpoint += "/items"
    deleted = api.delete(endpoint, headers=_mutation_headers(browser_headers))
    assert deleted.status_code == 204, deleted.text
    assert deleted.content == b""

    listed_suppliers = api.get("/api/v1/companies", headers=browser_headers)
    assert listed_suppliers.status_code == 200
    expected_counts = {"Remaining supplier": 1}
    if keep_supplier:
        expected_counts["Deleted supplier"] = 0
        assert api.get(endpoint, headers=browser_headers).json() == []
        assert api.delete(endpoint, headers=_mutation_headers(browser_headers)).status_code == 204
    assert {row["name"]: row["itemCount"] for row in listed_suppliers.json()} == expected_counts

    db_session.expire_all()
    assert (db_session.get(Company, company_id) is not None) == keep_supplier
    assert all(db_session.get(CatalogItem, item_id) is None for item_id in deleted_item_ids)
    assert db_session.get(CatalogItem, remaining_item_id) is not None
    assert all(db_session.get(ScanRecord, scan_id) is not None for scan_id in deleted_scan_ids)
    assert db_session.get(ScanRecord, remaining_scan_id) is not None
    assert db_session.get(ScanRecord, not_found_scan_id) is not None
    assert db_session.get(ScanRecord, ambiguous_scan_id) is not None

    for path, before in (
        (session_url, session_before_delete),
        (f"{session_url}/items", summary_before_delete),
        (f"{session_url}/scans", history_before_delete),
        (f"{session_url}/export.csv", export_before_delete),
    ):
        after = api.get(path, headers=browser_headers)
        assert after.status_code == 200
        assert after.content == before.content


@pytest.mark.parametrize("clear_catalog", [False, True], ids=["single-delete", "clear-items"])
def test_reintroduced_items_group_by_snapshot_data_not_catalog_identity(
    catalog_api, browser_headers, db_session, clear_catalog,
):
    api = catalog_api
    headers = _mutation_headers(browser_headers)
    supplier = make_company(db_session, name="History supplier")
    item = make_catalog_item(
        db_session, supplier, article_number="0001", ean="05001",
        description="Original description", netto_price=Decimal("2.00"),
    )
    session = make_inventory_session(db_session)
    db_session.commit()
    catalog_url = f"/api/v1/companies/{supplier.id}"
    session_url = f"/api/v1/sessions/{session.id}"
    scanner_id = str(uuid.uuid4())

    def scan(ean, target=None, *, url=session_url):
        response = api.post(f"{url}/scans", headers=headers, json={
            "requestId": str(uuid.uuid4()), "ean": ean, "scannerId": scanner_id, "targetScanId": target,
        })
        assert response.status_code == 200, response.text
        return response.json()

    def import_session(csv):
        return api.post(
            "/api/v1/sessions/import", data={"name": "Restored count"},
            files={"file": ("export.csv", csv, "text/csv")}, headers=headers,
        )

    first = scan(item.ean)["record"]
    quantity = scan("50", first["id"])
    assert quantity["record"]["status"] == "quantity_set"
    assert quantity["itemSummary"]["count"] == 5
    history = api.get(f"{session_url}/scans", headers=headers).json()
    export = api.get(f"{session_url}/export.csv", headers=headers).content
    imported = import_session(export)
    assert imported.status_code == 201, imported.text
    imported_url = f"/api/v1/sessions/{imported.json()['id']}"

    delete_url = f"{catalog_url}/items" if clear_catalog else f"/api/v1/items/{item.id}"
    assert api.delete(delete_url, headers=headers).status_code == 204
    assert api.get(f"{session_url}/scans", headers=headers).json() == history
    assert api.get(f"{session_url}/export.csv", headers=headers).content == export
    assert api.get(f"{imported_url}/export.csv", headers=headers).content == export
    restored_without_catalog = import_session(export)
    assert restored_without_catalog.status_code == 201, restored_without_catalog.text
    empty_catalog_session = f"/api/v1/sessions/{restored_without_catalog.json()['id']}"
    assert api.get(f"{empty_catalog_session}/export.csv", headers=headers).content == export

    retried = api.post(f"{session_url}/scans", headers=headers, json={
        "requestId": first["requestId"], "ean": item.ean, "scannerId": scanner_id,
    })
    assert retried.status_code == 200, retried.text
    assert retried.json()["record"]["id"] == first["id"]
    assert api.get(f"{session_url}/scans", headers=headers).json() == history

    restored = api.post(f"{catalog_url}/imports/commit", headers=headers, json={
        "rows": [{
            "lineNumber": 2, "articleNumber": item.article_number, "ean": item.ean,
            "description": "Updated description", "nettoPrice": "3.00",
        }],
    })
    assert restored.status_code == 200, restored.text
    assert restored.json()["acceptedCount"] == 1
    [new_catalog_item] = api.get(f"{catalog_url}/items", headers=headers).json()
    assert new_catalog_item["id"] != str(item.id)
    assert api.get(f"{session_url}/export.csv", headers=headers).content == export

    for url in (session_url, imported_url):
        continued = scan(item.ean, url=url)
        assert continued["itemSummary"]["articleNumber"] == item.article_number
        assert "catalogItemId" not in continued["itemSummary"]
        [row] = api.get(f"{url}/items", headers=headers).json()
        assert (row["count"], row["unitPrice"], row["summedPrice"]) == (6, "Varies", "13.00")
        assert row["description"] == "Updated description"

    updated_export = api.get(f"{session_url}/export.csv", headers=headers).content
    imported_again = import_session(updated_export)
    assert imported_again.status_code == 201, imported_again.text
    continued = scan(item.ean, url=f"/api/v1/sessions/{imported_again.json()['id']}")
    assert continued["itemSummary"]["count"] == 7
    assert continued["itemSummary"]["summedPrice"] == "16.00"

    assert api.delete(catalog_url, headers=headers).status_code == 204
    corrected = api.post(f"{session_url}/items/corrections", headers=headers, json={
        "requestId": str(uuid.uuid4()), "quantity": 2,
        "companyName": supplier.name, "articleNumber": item.article_number, "ean": item.ean,
    })
    assert corrected.status_code == 204, corrected.text
    [row] = api.get(f"{session_url}/items", headers=headers).json()
    assert (row["count"], row["unitPrice"], row["summedPrice"]) == (4, "2.00", "8.00")


@pytest.mark.parametrize("field,value", [("ean", "05002"), ("articleNumber", "A2")])
def test_recreating_a_catalog_item_requires_both_keys_to_continue_a_count(
    catalog_api, browser_headers, db_session, field, value,
):
    api = catalog_api
    headers = _mutation_headers(browser_headers)
    supplier = make_company(db_session)
    item = make_catalog_item(db_session, supplier, article_number="A1", description="Old", ean="05001")
    session = make_inventory_session(db_session)
    make_scan(db_session, session, item=item, status="matched", unit_price=item.netto_price)
    db_session.commit()

    assert api.delete(f"/api/v1/items/{item.id}", headers=headers).status_code == 204
    recreated = api.post(f"/api/v1/companies/{supplier.id}/items", headers=headers, json={
        "articleNumber": item.article_number, "ean": item.ean, "description": "New", "nettoPrice": "10.00",
        field: value,
    })
    assert recreated.status_code == 201, recreated.text
    session_url = f"/api/v1/sessions/{session.id}"
    scan = api.post(f"{session_url}/scans", headers=headers, json={
        "requestId": str(uuid.uuid4()), "ean": recreated.json()["ean"],
    })
    assert scan.status_code == 200, scan.text
    assert scan.json()["record"]["status"] == "matched"
    summary = api.get(f"{session_url}/items", headers=headers)
    assert summary.status_code == 200
    assert {row["description"]: row["count"] for row in summary.json()} == {"Old": 1, "New": 1}


def test_import_preview_reports_each_line_and_does_not_write_catalog(
    catalog_api, browser_headers, db_session
):
    api = catalog_api
    company = _create_company(api, browser_headers).json()
    csv_data = (
        "Artikelnummer;Artikelbezeichnung;EAN;Netto\n"
        "0001;First item;00000001;1.25\n"
        "0002;Missing price;00000002;bad\n"
    )

    file = {"file": ("items.csv", csv_data.encode("utf-8"), "text/csv")}
    preview = api.post(
        f"/api/v1/companies/{company['id']}/imports/preview",
        files=file,
        headers={**browser_headers, "Accept-Language": "en"},
    )
    german_preview = api.post(
        f"/api/v1/companies/{company['id']}/imports/preview",
        files=file,
        headers={**browser_headers, "Accept-Language": "de"},
    )

    assert preview.status_code == german_preview.status_code == 200
    body = preview.json()
    german_body = german_preview.json()
    assert body.keys() == german_body.keys()
    assert body["acceptedCount"] == german_body["acceptedCount"] == 1
    assert body["rejectedCount"] == german_body["rejectedCount"] == 1
    assert body["eanOverlapCount"] == german_body["eanOverlapCount"] == 0
    assert [row["lineNumber"] for row in body["rows"]] == [2, 3]
    assert [row["lineNumber"] for row in german_body["rows"]] == [2, 3]
    assert body["rows"][0]["accepted"] is german_body["rows"][0]["accepted"] is True
    expected_values = {
        "articleNumber": "0001",
        "description": "First item",
        "ean": "00000001",
        "nettoPrice": "1.25",
    }
    assert body["rows"][0]["values"] == german_body["rows"][0]["values"] == expected_values
    assert body["rows"][0]["reason"] is german_body["rows"][0]["reason"] is None
    assert body["rows"][1]["accepted"] is german_body["rows"][1]["accepted"] is False
    assert "Netto must be a nonnegative decimal" in body["rows"][1]["reason"]
    assert "Netto muss eine nichtnegative Dezimalzahl" in german_body["rows"][1]["reason"]
    assert body["rows"][1]["values"] == german_body["rows"][1]["values"]
    assert body["rows"][1].keys() == german_body["rows"][1].keys()
    db_session.expire_all()
    assert db_session.query(CatalogItem).count() == 0


def test_import_preview_counts_distinct_ready_eans_at_other_suppliers(
    catalog_api, browser_headers, db_session,
):
    target = make_company(db_session, name="Target", priority=Decimal("1"))
    first = make_company(db_session, name="First", priority=Decimal("2"))
    second = make_company(db_session, name="Second", priority=Decimal("3"))
    for company in (target, first, second):
        make_catalog_item(db_session, company, ean="0001")
    make_catalog_item(db_session, first, article_number="B", ean="0002")
    make_catalog_item(db_session, target, article_number="C", ean="0003")
    make_catalog_item(db_session, first, article_number="D", ean="0004")
    db_session.commit()

    csv_data = (
        "Artikelnummer;Artikelbezeichnung;EAN;Netto\n"
        "A-1;Listed by target and two others; 0001 ;1.00\n"
        "A-2;Repeated EAN;0001;1.00\n"
        "B;Listed by another supplier;0002;1.00\n"
        "C;Listed only by target;0003;1.00\n"
        "D;Rejected price;0004;bad\n"
        "E;Different EAN with no leading zeroes;1;1.00\n"
    )
    response = catalog_api.post(
        f"/api/v1/companies/{target.id}/imports/preview",
        files={"file": ("items.csv", csv_data.encode(), "text/csv")},
        headers=browser_headers,
    )

    assert response.status_code == 200
    body = response.json()
    assert body["eanOverlapCount"] == 2
    assert [row["accepted"] for row in body["rows"]] == [True, False, True, True, False, True]


def test_import_commit_upserts_revalidates_conflicts_and_commits_valid_rows(
    catalog_api, browser_headers, db_session
):
    api = catalog_api
    company = make_company(db_session, name="Import supplier")
    existing = make_catalog_item(
        db_session,
        company,
        article_number="0001",
        description="Old version",
        ean="00000001",
        netto_price=Decimal("2.00"),
    )
    make_catalog_item(
        db_session,
        company,
        article_number="0009",
        description="Reserved EAN",
        ean="00000009",
        netto_price=Decimal("9.00"),
    )
    db_session.commit()

    payload = {
        "rows": [
            {
                "lineNumber": 2,
                "articleNumber": "0001",
                "description": "Updated version",
                "ean": "00000001",
                "nettoPrice": "3.25",
            },
            {
                "lineNumber": 3,
                "articleNumber": "0002",
                "description": "Valid insert",
                "ean": "00000002",
                "nettoPrice": "0.50",
            },
            {
                "lineNumber": 4,
                "articleNumber": "0003",
                "description": "Existing EAN conflict",
                "ean": "00000009",
                "nettoPrice": "4.00",
            },
            {
                "lineNumber": 5,
                "articleNumber": "0004",
                "description": "Batch EAN first",
                "ean": "00000004",
                "nettoPrice": "4.00",
            },
            {
                "lineNumber": 6,
                "articleNumber": "0005",
                "description": "Batch EAN conflict",
                "ean": "00000004",
                "nettoPrice": "5.00",
            },
        ]
    }

    committed = api.post(
        f"/api/v1/companies/{company.id}/imports/commit",
        json=payload,
        headers=_mutation_headers(browser_headers),
    )

    assert committed.status_code == 200
    result = committed.json()
    assert result["acceptedCount"] == 3
    assert result["rejectedCount"] == 2
    assert [(row["lineNumber"], row["accepted"]) for row in result["rows"]] == [
        (2, True),
        (3, True),
        (4, False),
        (5, True),
        (6, False),
    ]
    assert "EAN" in result["rows"][2]["reason"]
    assert "00000009" not in result["rows"][2]["reason"]
    assert "EAN" in result["rows"][4]["reason"]
    db_session.expire_all()
    assert db_session.query(CatalogItem).filter_by(company_id=company.id).count() == 4
    db_session.refresh(existing)
    assert existing.description == "Updated version"
    assert existing.netto_price == Decimal("3.25")
    assert db_session.query(CatalogItem).filter_by(
        company_id=company.id, article_number="0002"
    ).one().ean == "00000002"


def test_import_commit_row_reasons_follow_locale_and_preserve_response_data(
    catalog_api, browser_headers, db_session
):
    api = catalog_api
    company = make_company(db_session, name="Localized import supplier")
    existing = make_catalog_item(
        db_session,
        company,
        article_number="0009",
        description="Existing item",
        ean="00000009",
        netto_price=Decimal("9.00"),
    )
    db_session.commit()
    payload = {
        "rows": [
            {
                "lineNumber": 2,
                "articleNumber": "0002",
                "description": "Conflicting EAN",
                "ean": "00000009",
                "nettoPrice": "5.00",
            }
        ]
    }
    responses = {}
    for locale in ("en", "de"):
        response = api.post(
            f"/api/v1/companies/{company.id}/imports/commit",
            json=payload,
            headers={**_mutation_headers(browser_headers), "Accept-Language": locale},
        )
        assert response.status_code == 200
        responses[locale] = response.json()

    english, german = responses["en"], responses["de"]
    assert english.keys() == german.keys() == {"rows", "acceptedCount", "rejectedCount"}
    assert english["acceptedCount"] == german["acceptedCount"] == 0
    assert english["rejectedCount"] == german["rejectedCount"] == 1
    english_row, german_row = english["rows"][0], german["rows"][0]
    assert english_row.keys() == german_row.keys() == {"lineNumber", "accepted", "values", "reason"}
    assert english_row["lineNumber"] == german_row["lineNumber"] == 2
    assert english_row["accepted"] is german_row["accepted"] is False
    assert english_row["values"] == german_row["values"] == {
        "articleNumber": "0002",
        "description": "Conflicting EAN",
        "ean": "00000009",
        "nettoPrice": "5.00",
    }
    assert "already used by this company" in english_row["reason"]
    assert "bereits verwendet" in german_row["reason"]
    assert english_row["reason"] != german_row["reason"]
    db_session.expire_all()
    assert db_session.query(CatalogItem).filter_by(company_id=company.id).count() == 1
    assert db_session.get(CatalogItem, existing.id) is not None


def test_import_commit_rolls_back_every_row_on_systemic_database_failure(
    catalog_api, browser_headers, db_session, test_engine
):
    api = catalog_api
    company = make_company(db_session, name="Atomic supplier")
    existing = make_catalog_item(
        db_session,
        company,
        article_number="0001",
        description="Before failure",
        ean="00000001",
        netto_price=Decimal("1.00"),
    )
    db_session.commit()
    payload = {
        "rows": [
            {
                "lineNumber": 2,
                "articleNumber": "0001",
                "description": "Should roll back",
                "ean": "00000001",
                "nettoPrice": "2.00",
            },
            {
                "lineNumber": 3,
                "articleNumber": "0002",
                "description": "Insert fails",
                "ean": "00000002",
                "nettoPrice": "3.00",
            },
        ]
    }
    insert_count = 0

    def fail_second_insert(connection, cursor, statement, parameters, context, executemany):
        nonlocal insert_count
        normalized = statement.lstrip().upper()
        if normalized.startswith(("INSERT INTO CATALOG_ITEMS", "UPDATE CATALOG_ITEMS")):
            insert_count += 1
            if insert_count == 2:
                raise OperationalError(statement, parameters, RuntimeError("database unavailable"))

    event.listen(test_engine, "before_cursor_execute", fail_second_insert)
    try:
        response = api.post(
            f"/api/v1/companies/{company.id}/imports/commit",
            json=payload,
            headers=_mutation_headers(browser_headers),
        )
    finally:
        event.remove(test_engine, "before_cursor_execute", fail_second_insert)

    assert response.status_code == 503
    assert response.json()["code"] == "service_unavailable"
    db_session.expire_all()
    assert db_session.query(CatalogItem).filter_by(company_id=company.id).count() == 1
    assert db_session.get(CatalogItem, existing.id).description == "Before failure"
