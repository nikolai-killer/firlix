from __future__ import annotations

import pytest
from pwdlib import PasswordHash

from app.core.localization import resolve_request_locale


@pytest.fixture(autouse=True)
def use_generated_test_password_hash(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("OPERATOR_PASSWORD_HASH", raising=False)


@pytest.mark.parametrize(
    ("header", "expected"),
    [
        ("de", "de"),
        ("de-DE,de;q=0.9", "de"),
        ("en", "en"),
        ("en-GB,en;q=0.9", "en"),
        (None, "de"),
        ("fr-CA,fr;q=0.8", "de"),
    ],
)
def test_accept_language_resolution_falls_back_to_german(header: str | None, expected: str) -> None:
    assert resolve_request_locale(header) == expected


@pytest.mark.parametrize(
    ("accept_language", "expected_message"),
    [
        ("de", "Ungültiger Benutzername oder ungültiges Passwort."),
        ("en", "Invalid username or password."),
        (None, "Ungültiger Benutzername oder ungültiges Passwort."),
        ("fr-CA", "Ungültiger Benutzername oder ungültiges Passwort."),
    ],
)
def test_login_error_messages_follow_request_locale(
    client,
    browser_headers,
    accept_language: str | None,
    expected_message: str,
) -> None:
    headers = dict(browser_headers)
    if accept_language is not None:
        headers["Accept-Language"] = accept_language

    response = client.post(
        "/api/v1/auth/login",
        json={"username": "operator", "password": "wrong-password"},
        headers=headers,
    )

    assert response.status_code == 401
    assert response.json() == {
        "code": "unauthorized",
        "message": expected_message,
        "details": None,
    }


@pytest.mark.parametrize(
    ("accept_language", "expected_message"),
    [
        ("de", "Der Sitzungsname muss 1 bis 200 nicht aus Leerzeichen bestehende Zeichen enthalten."),
        ("en", "Session name must contain 1 to 200 non-whitespace characters."),
        (None, "Der Sitzungsname muss 1 bis 200 nicht aus Leerzeichen bestehende Zeichen enthalten."),
        ("fr-CA", "Der Sitzungsname muss 1 bis 200 nicht aus Leerzeichen bestehende Zeichen enthalten."),
    ],
)
def test_request_validation_messages_follow_request_locale(
    client,
    browser_headers,
    accept_language: str | None,
    expected_message: str,
) -> None:
    login_response = client.post(
        "/api/v1/auth/login",
        json={"username": "operator", "password": "test-password"},
        headers=browser_headers,
    )
    assert login_response.status_code == 200

    headers = {**browser_headers, "X-CSRF-Token": login_response.json()["csrfToken"]}
    if accept_language is not None:
        headers["Accept-Language"] = accept_language

    response = client.post("/api/v1/sessions", json={"name": "   "}, headers=headers)

    assert response.status_code == 422
    body = response.json()
    assert body["code"] == "validation_error"
    assert body["message"] == (
        "The request contains invalid values."
        if accept_language == "en"
        else "Die Anfrage enthält ungültige Werte."
    )
    assert body["details"][0]["message"] == expected_message


@pytest.mark.parametrize(
    ("accept_language", "expected_message"),
    [
        ("de", "Der Wert muss Text sein."),
        ("en", "Input should be a valid string."),
    ],
)
def test_validation_type_messages_are_localized(
    client, browser_headers, accept_language: str, expected_message: str
) -> None:
    response = client.post(
        "/api/v1/auth/login",
        json={"username": 7, "password": "wrong-password"},
        headers={**browser_headers, "Accept-Language": accept_language},
    )

    assert response.status_code == 422
    body = response.json()
    assert body["code"] == "validation_error"
    assert body["details"][0]["message"] == expected_message
