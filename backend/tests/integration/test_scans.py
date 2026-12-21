import uuid
from decimal import Decimal

from sqlalchemy import event
from sqlalchemy.exc import OperationalError

import pytest

from app.core.auth import require_authenticated_operator, require_csrf
from app.models import ScanRecord
from tests.factories import make_catalog_item, make_company, make_inventory_session


@pytest.fixture
def private_api(client):
    from app.api.v1.export_routes import router as export_router
    from app.api.v1.item_summary_routes import router as item_summary_router
    from app.api.v1.preferences import router as preferences_router
    from app.api.v1.scan_routes import router as scan_router

    for router in (scan_router, item_summary_router, preferences_router, export_router):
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


def test_scan_submission_is_idempotent_and_returns_snapshots_and_summary(
    private_api, db_session, browser_headers
):
    inventory_session = make_inventory_session(db_session)
    company = make_company(db_session, discount_percent=Decimal("10"))
    make_catalog_item(
        db_session,
        company,
        article_number="0007",
        description="Leading zero product",
        ean="0000000042",
        netto_price=Decimal("10.00"),
    )
    db_session.commit()
    request_id = uuid.uuid4()
    payload = {"requestId": str(request_id), "ean": " 0000000042\t "}

    first = private_api.post(
        f"/api/v1/sessions/{inventory_session.id}/scans",
        json=payload,
        headers=_mutation_headers(browser_headers),
    )
    retry = private_api.post(
        f"/api/v1/sessions/{inventory_session.id}/scans",
        json={"requestId": str(request_id), "ean": "0000000042"},
        headers=_mutation_headers(browser_headers),
    )
    conflict = private_api.post(
        f"/api/v1/sessions/{inventory_session.id}/scans",
        json={"requestId": str(request_id), "ean": "0000000043"},
        headers=_mutation_headers(browser_headers),
    )

    assert first.status_code == 200
    body = first.json()
    assert body["record"]["requestId"] == str(request_id)
    assert body["record"]["sessionId"] == str(inventory_session.id)
    assert body["record"]["ean"] == "0000000042"
    assert body["record"]["status"] == "matched"
    assert body["record"]["companyName"] == company.name
    assert body["record"]["articleNumber"] == "0007"
    assert body["record"]["eanAtScan"] == "0000000042"
    assert body["record"]["nettoPrice"] == "10.00"
    assert body["record"]["discountPercent"] == "10.00"
    assert body["record"]["unitPrice"] == "9.00"
    assert body["itemSummary"]["catalogItemId"]
    assert body["itemSummary"]["count"] == 1
    assert body["itemSummary"]["summedPrice"] == "9.00"
    assert retry.status_code == 200
    assert retry.json()["record"]["id"] == body["record"]["id"]
    assert conflict.status_code == 409
    assert private_api.get(
        f"/api/v1/sessions/{inventory_session.id}/scans",
        headers=browser_headers,
    ).json() == [body["record"]]
    assert db_session.query(ScanRecord).count() == 1


def test_scan_history_and_items_are_session_scoped_for_unmatched_and_matched(
    private_api, db_session, browser_headers
):
    first_session = make_inventory_session(db_session, name="First")
    second_session = make_inventory_session(db_session, name="Second")
    first_company = make_company(db_session, name="Tie one", priority=Decimal("1"))
    make_catalog_item(db_session, first_company, ean="00042")
    second_company = make_company(db_session, name="Second session supplier", priority=Decimal("2"))
    make_catalog_item(db_session, second_company, description="Second session item", ean="00099")
    db_session.commit()

    for target_session, request_ean in (
        (first_session, "00042"),
        (first_session, "00123"),
        (second_session, "00099"),
    ):
        response = private_api.post(
            f"/api/v1/sessions/{target_session.id}/scans",
            json={"requestId": str(uuid.uuid4()), "ean": request_ean},
            headers=_mutation_headers(browser_headers),
        )
        assert response.status_code == 200

    first_activity = private_api.get(
        f"/api/v1/sessions/{first_session.id}/scans", headers=browser_headers
    )
    first_items = private_api.get(
        f"/api/v1/sessions/{first_session.id}/items", headers=browser_headers
    )
    second_items = private_api.get(
        f"/api/v1/sessions/{second_session.id}/items", headers=browser_headers
    )

    first_entries = first_activity.json()
    assert {entry["status"] for entry in first_entries} == {"not_found", "matched"}
    assert [(entry["scannedAt"], entry["id"]) for entry in first_entries] == sorted(
        ((entry["scannedAt"], entry["id"]) for entry in first_entries), reverse=True
    )
    assert first_items.json()[0]["companyName"] == "Tie one"
    assert len(second_items.json()) == 1
    assert second_items.json()[0]["description"] == "Second session item"
    assert second_items.json()[0]["count"] == 1


def test_not_found_sound_preference_uses_allowlisted_singleton(private_api, browser_headers):
    read_url = "/api/v1/preferences/not-found-sound"
    assert private_api.get(read_url, headers=browser_headers).json() == {"soundKey": "fail1"}

    changed = private_api.put(
        read_url,
        json={"soundKey": "fail2"},
        headers=_mutation_headers(browser_headers),
    )
    invalid = private_api.put(
        read_url,
        json={"soundKey": "../../secret.mp3"},
        headers=_mutation_headers(browser_headers),
    )

    assert changed.status_code == 200
    assert changed.json() == {"soundKey": "fail2"}
    assert invalid.status_code == 422
    assert private_api.get(read_url, headers=browser_headers).json() == {"soundKey": "fail2"}


def test_database_error_returns_safe_503_without_persisting_or_queueing(
    private_api, db_session, browser_headers, test_engine
):
    inventory_session = make_inventory_session(db_session)
    company = make_company(db_session)
    make_catalog_item(db_session, company, ean="00042")
    db_session.commit()

    def fail_scan_insert(connection, cursor, statement, parameters, context, executemany):
        if statement.lstrip().upper().startswith("INSERT INTO SCAN_RECORDS"):
            raise OperationalError(statement, parameters, RuntimeError("database unavailable"))

    event.listen(test_engine, "before_cursor_execute", fail_scan_insert)
    try:
        response = private_api.post(
            f"/api/v1/sessions/{inventory_session.id}/scans",
            json={"requestId": str(uuid.uuid4()), "ean": "00042"},
            headers=_mutation_headers(browser_headers),
        )
    finally:
        event.remove(test_engine, "before_cursor_execute", fail_scan_insert)

    assert response.status_code == 503
    assert response.json()["code"] == "service_unavailable"
    assert db_session.query(ScanRecord).count() == 0
