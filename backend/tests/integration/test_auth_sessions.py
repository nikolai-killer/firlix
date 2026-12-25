from __future__ import annotations

from datetime import datetime
from decimal import Decimal
import hashlib
import uuid

import pytest
from sqlalchemy import select
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.auth import require_authenticated_operator, require_csrf
from app.core.config import Settings
from app.models import InventorySession, LoginSession, ScanRecord
from tests.factories import make_catalog_item, make_company, make_inventory_session, make_scan


SESSION_COOKIE = "firlix_session"


@pytest.fixture(autouse=True)
def use_generated_test_password_hash(monkeypatch: pytest.MonkeyPatch) -> None:
    # The shared conftest has a static startup hash; Settings' environment alias
    # would otherwise override its generated test-password hash.
    monkeypatch.delenv("OPERATOR_PASSWORD_HASH", raising=False)


def mount_story_routers(client: TestClient) -> None:
    """Mount the feature routers while shared api/router.py is owned elsewhere."""
    from app.api.v1.auth import router as auth_router
    from app.api.v1.session_routes import router as sessions_router

    client.app.include_router(auth_router, prefix="/api/v1")
    client.app.include_router(sessions_router, prefix="/api/v1")


def login(client: TestClient, headers: dict[str, str], password: str = "test-password"):
    return client.post(
        "/api/v1/auth/login",
        json={"username": "operator", "password": password},
        headers=headers,
    )


def test_login_sets_host_only_opaque_cookie_and_returns_csrf_token(
    client: TestClient, browser_headers: dict[str, str], db_session
) -> None:
    mount_story_routers(client)

    response = login(client, browser_headers)

    assert response.status_code == 200, response.text
    assert response.json()["authenticated"] is True
    assert isinstance(response.json()["csrfToken"], str)
    assert response.json()["csrfToken"]
    cookie = next(cookie for cookie in client.cookies.jar if cookie.name == SESSION_COOKIE)
    assert cookie.value
    persisted_session = db_session.scalar(select(LoginSession))
    assert persisted_session is not None
    assert persisted_session.token_hash == hashlib.sha256(cookie.value.encode("utf-8")).hexdigest()
    assert persisted_session.token_hash != cookie.value
    assert cookie.domain_specified is False
    assert cookie.path == "/"
    set_cookie = response.headers["set-cookie"].lower()
    assert "httponly" in set_cookie
    assert "samesite=lax" in set_cookie
    assert "secure" not in set_cookie  # Test settings are not production settings.
    assert "domain=" not in set_cookie


def test_invalid_login_uses_generic_error_and_does_not_set_cookie(
    client: TestClient, browser_headers: dict[str, str]
) -> None:
    mount_story_routers(client)

    response = login(client, browser_headers, password="wrong-password")

    assert response.status_code == 401
    assert response.json() == {
        "code": "unauthorized",
        "message": "Ungültiger Benutzername oder ungültiges Passwort.",
        "details": None,
    }
    assert SESSION_COOKIE not in client.cookies


def test_login_attempts_are_rate_limited_by_client_address(
    client: TestClient,
    settings: Settings,
    browser_headers: dict[str, str],
) -> None:
    from app.services import auth as auth_service

    settings.login_rate_limit = 1
    auth_service._clear_client_attempts("testclient")
    mount_story_routers(client)

    first_attempt = login(client, browser_headers, password="wrong-password")
    second_attempt = login(client, browser_headers, password="wrong-password")

    assert first_attempt.status_code == 401
    assert second_attempt.status_code == 429
    assert second_attempt.json()["code"] == "rate_limited"
    auth_service._clear_client_attempts("testclient")


def test_configuration_without_explicit_credentials_fails_closed(monkeypatch: pytest.MonkeyPatch) -> None:
    for key in (
        "DATABASE_URL",
        "OPERATOR_USERNAME",
        "OPERATOR_PASSWORD_HASH",
        "SESSION_SIGNING_KEY",
        "PUBLIC_FRONTEND_URL",
        "PUBLIC_API_URL",
    ):
        monkeypatch.delenv(key, raising=False)

    with pytest.raises(ValidationError):
        Settings()


def test_session_restoration_returns_operator_and_stable_csrf_token(
    client: TestClient, browser_headers: dict[str, str]
) -> None:
    mount_story_routers(client)
    logged_in = login(client, browser_headers)
    assert logged_in.status_code == 200

    response = client.get("/api/v1/auth/session")

    assert response.status_code == 200
    assert response.json() == {
        "authenticated": True,
        "csrfToken": logged_in.json()["csrfToken"],
        "operator": {"username": "operator"},
    }


def test_session_restore_reports_unauthenticated_without_cookie(client: TestClient) -> None:
    mount_story_routers(client)

    response = client.get("/api/v1/auth/session")

    assert response.status_code == 200
    assert response.json() == {"authenticated": False}


def test_logout_requires_csrf_and_revokes_session(
    client: TestClient, browser_headers: dict[str, str]
) -> None:
    mount_story_routers(client)
    logged_in = login(client, browser_headers)
    assert logged_in.status_code == 200

    rejected = client.post("/api/v1/auth/logout", headers=browser_headers)
    assert rejected.status_code == 403
    assert rejected.json()["code"] == "csrf_invalid"

    logout = client.post(
        "/api/v1/auth/logout",
        headers={**browser_headers, "X-CSRF-Token": logged_in.json()["csrfToken"]},
    )
    assert logout.status_code == 200
    assert logout.json() == {"authenticated": False}
    assert client.cookies.get(SESSION_COOKIE) in (None, "")
    assert client.get("/api/v1/auth/session").json() == {"authenticated": False}


def test_logout_rejects_wrong_csrf_token(
    client: TestClient, browser_headers: dict[str, str]
) -> None:
    mount_story_routers(client)
    assert login(client, browser_headers).status_code == 200

    response = client.post(
        "/api/v1/auth/logout",
        headers={**browser_headers, "X-CSRF-Token": "not-the-session-token"},
    )

    assert response.status_code == 403
    assert response.json()["code"] == "csrf_invalid"
    assert client.get("/api/v1/auth/session").json()["authenticated"] is True


def test_authenticated_session_create_list_and_read_with_persisted_counts(
    client: TestClient,
    browser_headers: dict[str, str],
    db_session,
) -> None:
    mount_story_routers(client)
    logged_in = login(client, browser_headers)
    assert logged_in.status_code == 200
    csrf_headers = {**browser_headers, "X-CSRF-Token": logged_in.json()["csrfToken"]}

    created = client.post(
        "/api/v1/sessions",
        json={"name": "  Evening count  "},
        headers=csrf_headers,
    )
    assert created.status_code == 201
    created_body = created.json()
    assert created_body["name"] == "Evening count"
    assert created_body["totalScans"] == 0
    assert created_body["matchedScans"] == 0
    assert created_body["id"]
    datetime.fromisoformat(created_body["createdAt"])
    datetime.fromisoformat(created_body["updatedAt"])

    inventory_session = db_session.get(InventorySession, uuid.UUID(created_body["id"]))
    assert inventory_session is not None
    company = make_company(db_session)
    item = make_catalog_item(db_session, company)
    make_scan(db_session, inventory_session, status="matched", item=item, unit_price=item.netto_price)
    make_scan(db_session, inventory_session, status="not_found")
    db_session.commit()

    listed = client.get("/api/v1/sessions")
    assert listed.status_code == 200
    listed_session = next(item for item in listed.json() if item["id"] == created_body["id"])
    assert listed_session == {
        "id": created_body["id"],
        "name": "Evening count",
        "createdAt": created_body["createdAt"],
        "updatedAt": created_body["updatedAt"],
        "totalScans": 2,
        "matchedScans": 1,
    }

    read = client.get(f"/api/v1/sessions/{created_body['id']}")
    assert read.status_code == 200
    assert read.json() == listed_session


def test_session_delete_removes_session_and_its_scan_history(
    client: TestClient,
    browser_headers: dict[str, str],
    db_session,
) -> None:
    mount_story_routers(client)

    client.app.dependency_overrides[require_authenticated_operator] = lambda: "operator"
    client.app.dependency_overrides[require_csrf] = lambda: None

    inventory_session = make_inventory_session(db_session, name="Old count")
    make_scan(db_session, inventory_session, status="not_found")
    session_id = inventory_session.id
    db_session.commit()

    deleted = client.delete(f"/api/v1/sessions/{session_id}", headers=browser_headers)

    assert deleted.status_code == 204
    assert deleted.content == b""
    assert db_session.scalar(select(InventorySession.id).where(InventorySession.id == session_id)) is None
    assert db_session.scalars(
        select(ScanRecord).where(ScanRecord.session_id == session_id)
    ).all() == []
    assert client.get(f"/api/v1/sessions/{session_id}").status_code == 404


def test_blank_session_name_is_rejected_with_error_envelope(
    client: TestClient, browser_headers: dict[str, str]
) -> None:
    mount_story_routers(client)
    logged_in = login(client, browser_headers)
    assert logged_in.status_code == 200
    headers = {**browser_headers, "X-CSRF-Token": logged_in.json()["csrfToken"]}

    for name in ("", "   ", "\t\n"):
        response = client.post("/api/v1/sessions", json={"name": name}, headers=headers)
        assert response.status_code == 422
        assert set(response.json()) == {"code", "message", "details"}
        assert response.json()["code"] == "validation_error"


def test_session_routes_require_authentication(
    client: TestClient, browser_headers: dict[str, str]
) -> None:
    mount_story_routers(client)

    response = client.get("/api/v1/sessions")

    assert response.status_code == 401
    assert response.json()["code"] == "unauthorized"


def test_unknown_session_returns_consistent_not_found_error(
    client: TestClient, browser_headers: dict[str, str]
) -> None:
    mount_story_routers(client)
    assert login(client, browser_headers).status_code == 200

    response = client.get(f"/api/v1/sessions/{uuid.uuid4()}")

    assert response.status_code == 404
    assert set(response.json()) == {"code", "message", "details"}
    assert response.json()["code"] == "not_found"


def test_login_requires_exact_frontend_origin(client: TestClient) -> None:
    mount_story_routers(client)

    response = client.post(
        "/api/v1/auth/login",
        json={"username": "operator", "password": "test-password"},
        headers={"Origin": "http://localhost:8080/"},
    )

    assert response.status_code == 403
    assert response.json()["code"] == "origin_forbidden"


def test_cookie_authenticated_mutation_requires_exact_frontend_origin(
    client: TestClient, browser_headers: dict[str, str]
) -> None:
    mount_story_routers(client)
    logged_in = login(client, browser_headers)
    assert logged_in.status_code == 200

    response = client.post(
        "/api/v1/sessions",
        json={"name": "Evening count"},
        headers={
            "Origin": "http://localhost:8080/",
            "X-CSRF-Token": logged_in.json()["csrfToken"],
        },
    )

    assert response.status_code == 403
    assert response.json()["code"] == "origin_forbidden"


def test_password_hash_cli_prints_only_argon2id_hash(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    from app.core import auth

    passwords = iter(("never-print-this", "never-print-this"))
    monkeypatch.setattr(auth.getpass, "getpass", lambda _prompt: next(passwords))

    assert auth.main(["hash-password"]) == 0

    output = capsys.readouterr().out.strip()
    assert output.startswith("$argon2id$")
    assert "never-print-this" not in output
    assert len(output.splitlines()) == 1


def test_clearing_supplier_items_requires_login_and_csrf(client, browser_headers, db_session):
    supplier = make_company(db_session)
    make_catalog_item(db_session, supplier)
    db_session.commit()
    path = f"/api/v1/companies/{supplier.id}/items"

    assert client.delete(path, headers=browser_headers).status_code == 401
    logged_in = login(client, browser_headers)
    assert logged_in.status_code == 200
    assert client.delete(path, headers=browser_headers).status_code == 403
    assert len(client.get(path).json()) == 1

    headers = {**browser_headers, "X-CSRF-Token": logged_in.json()["csrfToken"]}
    assert client.delete(path, headers=headers).status_code == 204
    assert client.get(path).json() == []


def test_real_authenticated_requests_keep_service_transactions_clean(
    client: TestClient,
    browser_headers: dict[str, str],
    db_session,
) -> None:
    from app.api.v1.preferences import router as preferences_router
    from app.api.v1.scan_routes import router as scan_router

    mount_story_routers(client)
    client.app.include_router(scan_router, prefix="/api/v1")
    client.app.include_router(preferences_router, prefix="/api/v1")

    inventory_session = make_inventory_session(db_session)
    company = make_company(db_session, discount_percent=Decimal("10"))
    item = make_catalog_item(db_session, company, ean="0000006042")
    db_session.commit()

    logged_in = login(client, browser_headers)
    assert logged_in.status_code == 200
    csrf_headers = {**browser_headers, "X-CSRF-Token": logged_in.json()["csrfToken"]}

    sound_url = "/api/v1/preferences/not-found-sound"
    sound_read = client.get(sound_url)
    assert sound_read.status_code == 200
    assert sound_read.json() == {"soundKey": "fail1"}

    sound_updated = client.put(sound_url, json={"soundKey": "fail2"}, headers=csrf_headers)
    assert sound_updated.status_code == 200
    assert sound_updated.json() == {"soundKey": "fail2"}

    request_id = uuid.uuid4()
    scanned = client.post(
        f"/api/v1/sessions/{inventory_session.id}/scans",
        json={"requestId": str(request_id), "ean": item.ean},
        headers=csrf_headers,
    )
    assert scanned.status_code == 200, scanned.text
    assert scanned.json()["record"]["status"] == "matched"
    assert scanned.json()["record"]["unitPrice"] == "9.00"

    db_session.expire_all()
    saved = db_session.scalar(select(ScanRecord).where(ScanRecord.client_request_id == request_id))
    assert saved is not None
    assert saved.scanned_ean == item.ean
    scan_id = saved.id
    db_session.rollback()

    undo_url = f"/api/v1/sessions/{inventory_session.id}/scans/{scan_id}"
    assert client.delete(undo_url, headers=browser_headers).status_code == 403
    undone = client.delete(undo_url, headers=csrf_headers)
    assert undone.status_code == 204, undone.text
    assert db_session.get(ScanRecord, scan_id) is None
