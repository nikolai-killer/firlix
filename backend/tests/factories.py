from decimal import Decimal
import uuid

from sqlalchemy.orm import Session

from app.models import CatalogItem, Company, InventorySession, ScanRecord


def make_company(
    session: Session,
    *,
    name: str = "Sample supplier",
    discount_percent: Decimal = Decimal("0"),
    priority: Decimal = Decimal("1"),
    is_active: bool = True,
) -> Company:
    company = Company(name=name, discount_percent=discount_percent, priority=priority, is_active=is_active)
    session.add(company)
    session.flush()
    return company


def make_catalog_item(
    session: Session,
    company: Company,
    *,
    article_number: str = "A-1",
    description: str = "Sample item",
    ean: str = "0001234567890",
    netto_price: Decimal = Decimal("10.00"),
    is_active: bool = True,
) -> CatalogItem:
    item = CatalogItem(
        company_id=company.id,
        article_number=article_number,
        description=description,
        ean=ean,
        netto_price=netto_price,
        is_active=is_active,
    )
    session.add(item)
    session.flush()
    return item


def make_inventory_session(session: Session, *, name: str = "Morning count") -> InventorySession:
    inventory_session = InventorySession(name=name)
    session.add(inventory_session)
    session.flush()
    return inventory_session


def make_scan(
    session: Session,
    inventory_session: InventorySession,
    *,
    ean: str = "0001234567890",
    status: str = "not_found",
    item: CatalogItem | None = None,
    unit_price: Decimal | None = None,
    request_id: uuid.UUID | None = None,
) -> ScanRecord:
    record = ScanRecord(
        session_id=inventory_session.id,
        client_request_id=request_id or uuid.uuid4(),
        scanned_ean=ean,
        status=status,
        catalog_item_id=item.id if item else None,
        company_name_at_scan=item.company.name if item else None,
        article_number_at_scan=item.article_number if item else None,
        description_at_scan=item.description if item else None,
        ean_at_scan=item.ean if item else None,
        netto_price_at_scan=item.netto_price if item else None,
        discount_percent_at_scan=Decimal("0") if item else None,
        unit_price_at_scan=unit_price,
    )
    session.add(record)
    session.flush()
    return record
