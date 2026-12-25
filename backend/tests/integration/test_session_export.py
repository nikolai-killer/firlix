import csv
import io
import uuid
from codecs import BOM_UTF8
from datetime import UTC, datetime
from decimal import Decimal
from urllib.parse import unquote

import pytest

from app.core.auth import require_authenticated_operator, require_csrf
from app.models import ScanRecord
from tests.factories import make_catalog_item, make_company, make_inventory_session


@pytest.fixture
def private_api(client):
    from app.api.v1.export_routes import router as export_router
    from app.api.v1.item_summary_routes import router as item_summary_router
    from app.api.v1.scan_routes import router as scan_router

    for router in (scan_router, item_summary_router, export_router):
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


def _scan(client, browser_headers, session_id, ean):
    response = client.post(
        f"/api/v1/sessions/{session_id}/scans",
        json={"requestId": str(uuid.uuid4()), "ean": ean},
        headers=_mutation_headers(browser_headers),
    )
    assert response.status_code == 200
    return response.json()


def test_export_matches_alphabetical_item_summary_and_escapes_formula_cells(
    private_api, db_session, browser_headers
):
    inventory_session = make_inventory_session(db_session)
    other_session = make_inventory_session(db_session)
    company = make_company(db_session, name="=Möbel & Zubehör")
    variable_item = make_catalog_item(
        db_session,
        company,
        article_number="+0001",
        description='Zebra; "large"\ncontinued',
        ean="@00042",
        netto_price=Decimal("1.00"),
    )
    make_catalog_item(
        db_session,
        company,
        article_number="\t0002",
        description="Apple",
        ean="06043",
        netto_price=Decimal("4.00"),
    )
    make_catalog_item(
        db_session,
        company,
        article_number="\r0003",
        description="Carrot",
        ean="-00044",
        netto_price=Decimal("5.00"),
    )
    db_session.commit()

    _scan(private_api, browser_headers, inventory_session.id, "@00042")
    variable_item.netto_price = Decimal("2.10")
    db_session.commit()
    _scan(private_api, browser_headers, inventory_session.id, "@00042")
    _scan(private_api, browser_headers, inventory_session.id, "06043")
    _scan(private_api, browser_headers, inventory_session.id, "-00044")
    unmatched = _scan(private_api, browser_headers, inventory_session.id, "06045")
    assert unmatched["record"]["status"] == "not_found"
    _scan(private_api, browser_headers, other_session.id, "06043")

    summary_response = private_api.get(
        f"/api/v1/sessions/{inventory_session.id}/items", headers=browser_headers
    )
    export_response = private_api.get(
        f"/api/v1/sessions/{inventory_session.id}/export.csv",
        headers={**browser_headers, "Accept-Language": "en"},
    )

    assert summary_response.status_code == 200
    summaries = summary_response.json()
    assert [row["description"] for row in summaries] == ["Apple", "Carrot", 'Zebra; "large"\ncontinued']
    assert summaries[-1]["unitPrice"] == "Varies"
    assert summaries[-1]["summedPrice"] == "3.10"
    assert summaries[-1]["count"] == 2

    assert export_response.status_code == 200
    assert export_response.headers["content-type"].startswith("text/csv; charset=utf-8")
    assert export_response.content.startswith(BOM_UTF8)
    rows = list(csv.reader(io.StringIO(export_response.content.decode("utf-8-sig"), newline=""), delimiter=";"))
    assert rows[0] == [
        "Firma",
        "EAN-Nummer",
        "Artikel-Nr",
        "Bezeichnung",
        "Preis",
        "Anzahl",
        "Gesamtpreis",
    ]
    assert [row[3] for row in rows[1:-1]] == [
        "Apple",
        "Carrot",
        'Zebra; "large"\ncontinued',
    ]
    assert rows[1][0] == "'=Möbel & Zubehör"
    assert rows[1][1] == "06043"
    assert rows[1][2] == "'\t0002"
    assert rows[1][4:] == ["4.00", "1", "4.00"]
    assert rows[2][1] == "'-00044"
    assert rows[2][2] == "'\r0003"
    assert rows[3][1] == "'@00042"
    assert rows[3][2] == "'+0001"
    assert rows[3][4:] == ["Varies", "2", "3.10"]
    assert rows[-1] == ["", "", "", "", "", "Gesamtpreis:", "12.10"]
    assert db_session.query(ScanRecord).filter_by(session_id=other_session.id).count() == 1


def test_empty_session_export_returns_utf8_header_and_zero_total(private_api, db_session, browser_headers):
    inventory_session = make_inventory_session(db_session)
    db_session.commit()

    response = private_api.get(
        f"/api/v1/sessions/{inventory_session.id}/export.csv", headers=browser_headers
    )

    assert response.status_code == 200
    assert response.content == BOM_UTF8 + (
        b'"Firma";"EAN-Nummer";"Artikel-Nr";"Bezeichnung";"Preis";"Anzahl";"Gesamtpreis"\r\n'
        b";;;;;Gesamtpreis:;0.00\r\n"
    )


@pytest.mark.parametrize(
    ("created_at", "locale", "date"),
    [
        (datetime(2026, 2, 2, 23, 30, tzinfo=UTC), "de", "2026-02-03"),
        (datetime(2026, 7, 2, 22, 30, tzinfo=UTC), "en", "2026-07-03"),
    ],
)
def test_export_filename_uses_berlin_creation_date(
    private_api, db_session, browser_headers, created_at, locale, date
):
    inventory_session = make_inventory_session(db_session, name="München Süd")
    inventory_session.created_at = created_at
    inventory_session.updated_at = datetime(2026, 12, 10, tzinfo=UTC)
    db_session.commit()

    response = private_api.get(
        f"/api/v1/sessions/{inventory_session.id}/export.csv",
        headers={**browser_headers, "Accept-Language": locale},
    )

    assert response.status_code == 200
    assert response.headers["access-control-expose-headers"] == "Content-Disposition"
    assert response.headers["content-disposition"] == (
        f'attachment; filename="Munchen Sud-{date}.csv"; '
        f"filename*=UTF-8''M%C3%BCnchen%20S%C3%BCd-{date}.csv"
    )


@pytest.mark.parametrize(
    ("session_name", "filename"),
    [
        ('München/\r\n"Süd', "München-Süd-2026-02-03.csv"),
        ("NUL.txt", "_NUL.txt-2026-02-03.csv"),
        ("ä" * 119 + "花" * 81, "ä" * 119 + "-2026-02-03.csv"),
    ],
)
def test_export_filename_is_portable(private_api, db_session, browser_headers, session_name, filename):
    inventory_session = make_inventory_session(db_session, name=session_name)
    inventory_session.created_at = datetime(2026, 2, 3, 10, tzinfo=UTC)
    db_session.commit()

    response = private_api.get(
        f"/api/v1/sessions/{inventory_session.id}/export.csv", headers=browser_headers
    )

    assert response.status_code == 200
    disposition = response.headers["content-disposition"]
    assert "\r" not in disposition and "\n" not in disposition
    assert unquote(disposition.split("; filename*=UTF-8''", 1)[1]) == filename
    db_session.refresh(inventory_session)
    assert inventory_session.name == session_name


def test_undo_updates_session_counts_and_export(private_api, db_session, browser_headers):
    inventory_session = make_inventory_session(db_session)
    company = make_company(db_session, discount_percent=Decimal("25"))
    item = make_catalog_item(
        db_session,
        company,
        article_number="ART-UNDO",
        description="Undo item",
        ean="06042",
        netto_price=Decimal("10.00"),
    )
    db_session.commit()

    first = _scan(private_api, browser_headers, inventory_session.id, item.ean)
    private_api.post(
        f"/api/v1/sessions/{inventory_session.id}/scans",
        json={"requestId": str(uuid.uuid4()), "ean": "06123"},
        headers=_mutation_headers(browser_headers),
    )
    second = _scan(private_api, browser_headers, inventory_session.id, item.ean)

    undo_response = private_api.delete(
        f"/api/v1/sessions/{inventory_session.id}/scans/{second['record']['id']}",
        headers=_mutation_headers(browser_headers),
    )
    assert undo_response.status_code == 204

    session_response = private_api.get(f"/api/v1/sessions/{inventory_session.id}", headers=browser_headers)
    assert session_response.status_code == 200
    assert session_response.json()["totalScans"] == 2
    assert session_response.json()["matchedScans"] == 1

    export_response = private_api.get(
        f"/api/v1/sessions/{inventory_session.id}/export.csv",
        headers={**browser_headers, "Accept-Language": "en"},
    )
    assert export_response.status_code == 200
    rows = list(csv.reader(io.StringIO(export_response.content.decode("utf-8-sig"), newline=""), delimiter=";"))
    assert rows[1][3] == "Undo item"
    assert rows[1][5:] == ["1", "7.50"]
    assert rows[-1] == ["", "", "", "", "", "Gesamtpreis:", "7.50"]
    db_session.expire_all()
    assert db_session.get(ScanRecord, uuid.UUID(second["record"]["id"])) is None
    assert db_session.get(ScanRecord, uuid.UUID(first["record"]["id"])) is not None
