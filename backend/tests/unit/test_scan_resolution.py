from datetime import UTC, datetime
from decimal import Decimal
import uuid

import pytest

from app.core.errors import AppError
from app.models import ScanRecord
from app.services.scanning import process_scan
from app.services.session_summaries import get_item_summaries
from app.services.sessions import list_inventory_sessions
from tests.factories import make_catalog_item, make_company, make_inventory_session


def test_resolves_exact_trimmed_ean_with_leading_zeroes_and_rounds_half_up(db_session) -> None:
    inventory_session = make_inventory_session(db_session)
    higher_priority = make_company(db_session, name="Later supplier", priority=Decimal("2"))
    winner = make_company(
        db_session,
        name="Preferred supplier",
        discount_percent=Decimal("50.00"),
        priority=Decimal("0.5"),
    )
    make_catalog_item(
        db_session,
        higher_priority,
        article_number="A-2",
        ean="0000000006042",
        netto_price=Decimal("8.00"),
    )
    item = make_catalog_item(
        db_session,
        winner,
        article_number="0007",
        description="Leading zero item",
        ean="0000000006042",
        netto_price=Decimal("0.01"),
    )
    db_session.commit()

    result = process_scan(
        db_session,
        session_id=inventory_session.id,
        request_id=uuid.uuid4(),
        ean=" 0000000006042 \t",
    )

    assert result is not None
    assert result.record.status == "matched"
    assert result.record.scanned_ean == "0000000006042"
    assert result.record.catalog_item_id == item.id
    assert result.record.company_name_at_scan == "Preferred supplier"
    assert result.record.article_number_at_scan == "0007"
    assert result.record.ean_at_scan == "0000000006042"
    assert result.record.netto_price_at_scan == Decimal("0.01")
    assert result.record.discount_percent_at_scan == Decimal("50.00")
    assert result.record.unit_price_at_scan == Decimal("0.01")
    assert result.item_summary is not None
    assert result.item_summary.unit_price == "0.01"
    assert result.item_summary.summed_price == "0.01"


def test_lower_priority_company_wins_scan_matching_and_priorities_snapshot_to_recorded_scans(db_session) -> None:
    inventory_session = make_inventory_session(db_session)
    higher_priority = make_company(db_session, name="Later supplier", priority=Decimal("2"))
    winner = make_company(
        db_session,
        name="Preferred supplier",
        discount_percent=Decimal("50.00"),
        priority=Decimal("0.5"),
    )
    winner_item = make_catalog_item(
        db_session,
        winner,
        article_number="0007",
        description="Leading zero item",
        ean="0000000006042",
        netto_price=Decimal("0.01"),
    )
    make_catalog_item(
        db_session,
        higher_priority,
        article_number="A-2",
        ean="0000000006042",
        netto_price=Decimal("8.00"),
    )
    db_session.commit()

    result = process_scan(
        db_session,
        session_id=inventory_session.id,
        request_id=uuid.uuid4(),
        ean=" 0000000006042 \t",
    )

    assert result is not None
    assert result.record.status == "matched"
    assert result.record.scanned_ean == "0000000006042"
    assert result.record.catalog_item_id == winner_item.id
    assert result.record.company_name_at_scan == "Preferred supplier"
    assert result.record.article_number_at_scan == "0007"
    assert result.record.ean_at_scan == "0000000006042"
    assert result.record.netto_price_at_scan == Decimal("0.01")
    assert result.record.discount_percent_at_scan == Decimal("50.00")
    assert result.record.unit_price_at_scan == Decimal("0.01")
    assert result.item_summary is not None
    assert result.item_summary.catalog_item_id == winner_item.id
    assert result.item_summary.unit_price == "0.01"
    assert result.item_summary.summed_price == "0.01"

    winner.priority = Decimal("3")
    db_session.commit()

    second_result = process_scan(
        db_session,
        session_id=inventory_session.id,
        request_id=uuid.uuid4(),
        ean="0000000006042",
    )

    assert second_result is not None
    assert second_result.record.catalog_item_id == higher_priority.items[0].id
    assert second_result.record.company_name_at_scan == "Later supplier"
    assert second_result.record.article_number_at_scan == "A-2"
    assert second_result.record.ean_at_scan == "0000000006042"
    assert second_result.record.netto_price_at_scan == Decimal("8.00")
    assert second_result.record.discount_percent_at_scan == Decimal("0")
    assert second_result.record.unit_price_at_scan == Decimal("8.00")

    summaries = get_item_summaries(db_session, inventory_session.id)
    assert len(summaries) == 2
    assert {summary.catalog_item_id for summary in summaries} == {winner_item.id, higher_priority.items[0].id}


def test_absent_ean_is_persisted_as_not_found_without_numeric_coercion(db_session) -> None:
    inventory_session = make_inventory_session(db_session)
    company = make_company(db_session)
    make_catalog_item(db_session, company, ean="6123")
    db_session.commit()

    result = process_scan(
        db_session,
        session_id=inventory_session.id,
        request_id=uuid.uuid4(),
        ean="06123",
    )

    assert result is not None
    assert result.record.status == "not_found"
    assert result.record.scanned_ean == "06123"
    assert result.record.catalog_item_id is None
    assert result.record.unit_price_at_scan is None
    assert result.item_summary is None


def test_same_request_id_reuses_record_but_conflicting_payload_returns_409(db_session) -> None:
    inventory_session = make_inventory_session(db_session)
    company = make_company(db_session)
    make_catalog_item(db_session, company, ean="06042")
    db_session.commit()
    request_id = uuid.uuid4()

    original = process_scan(
        db_session,
        session_id=inventory_session.id,
        request_id=request_id,
        ean="06042",
    )
    retry = process_scan(
        db_session,
        session_id=inventory_session.id,
        request_id=request_id,
        ean=" 06042 ",
    )

    assert original is not None and retry is not None
    assert retry.record.id == original.record.id
    assert db_session.query(ScanRecord).count() == 1
    with pytest.raises(AppError) as error:
        process_scan(
            db_session,
            session_id=inventory_session.id,
            request_id=request_id,
            ean="06043",
        )
    assert error.value.status_code == 409
    assert db_session.query(ScanRecord).count() == 1


def test_scan_moves_session_to_front_of_recent_session_list(db_session) -> None:
    recently_scanned = make_inventory_session(db_session, name="Recently scanned")
    otherwise_newer = make_inventory_session(db_session, name="Newer, not scanned")
    recently_scanned.updated_at = datetime(2020, 1, 1, tzinfo=UTC)
    otherwise_newer.updated_at = datetime(2021, 1, 1, tzinfo=UTC)
    db_session.commit()

    result = process_scan(
        db_session,
        session_id=recently_scanned.id,
        request_id=uuid.uuid4(),
        ean="unknown-ean",
    )

    assert result is not None
    sessions = list_inventory_sessions(db_session)
    assert [session.id for session in sessions] == [recently_scanned.id, otherwise_newer.id]
    assert sessions[0].updated_at == result.record.scanned_at


def test_changed_catalog_values_keep_event_snapshots_and_summary_varies(db_session) -> None:
    inventory_session = make_inventory_session(db_session)
    company = make_company(
        db_session,
        name="Snapshot supplier",
        discount_percent=Decimal("10"),
    )
    item = make_catalog_item(
        db_session,
        company,
        article_number="ART-1",
        description="Snapshot item",
        ean="06042",
        netto_price=Decimal("10.00"),
    )
    db_session.commit()

    first = process_scan(
        db_session,
        session_id=inventory_session.id,
        request_id=uuid.uuid4(),
        ean="06042",
    )
    assert first is not None
    item.description = "Renamed in catalog"
    item.netto_price = Decimal("20.00")
    company.name = "Renamed supplier"
    company.discount_percent = Decimal("0")
    db_session.commit()

    second = process_scan(
        db_session,
        session_id=inventory_session.id,
        request_id=uuid.uuid4(),
        ean="06042",
    )
    assert second is not None

    summaries = get_item_summaries(db_session, inventory_session.id)
    assert len(summaries) == 1
    summary = summaries[0]
    assert summary.catalog_item_id == item.id
    assert summary.company_name == "Renamed supplier"
    assert summary.description == "Renamed in catalog"
    assert summary.count == 2
    assert summary.unit_price == "Varies"
    assert summary.summed_price == "29.00"
    assert first.record.company_name_at_scan == "Snapshot supplier"
    assert first.record.description_at_scan == "Snapshot item"
    assert first.record.netto_price_at_scan == Decimal("10.00")
    assert first.record.discount_percent_at_scan == Decimal("10.00")
    assert first.record.unit_price_at_scan == Decimal("9.00")


def test_empty_ean_is_ignored_and_deleted_catalog_entries_do_not_match(db_session) -> None:
    inventory_session = make_inventory_session(db_session)
    company = make_company(db_session)
    item = make_catalog_item(db_session, company, ean="06042")
    db_session.commit()

    db_session.delete(item)
    db_session.commit()

    assert process_scan(
        db_session,
        session_id=inventory_session.id,
        request_id=uuid.uuid4(),
        ean=" \t ",
    ) is None
    result = process_scan(
        db_session,
        session_id=inventory_session.id,
        request_id=uuid.uuid4(),
        ean="06042",
    )

    assert result is not None
    assert result.record.status == "not_found"
    assert db_session.query(ScanRecord).count() == 1
