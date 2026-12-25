from decimal import Decimal, ROUND_FLOOR
import uuid

from sqlalchemy import delete, func, insert, select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session
from sqlalchemy.sql.elements import ColumnElement

from app.core.errors import AppError
from app.core.localization import translate
from app.models import CatalogItem, Company, RetiredCatalogItemIdentity
from app.schemas.catalog import CatalogItemCreate, CatalogItemPatch, CompanyCreate, CompanyPatch


def _not_found(resource: str) -> AppError:
    key = {"Company": "catalog.not_found.company", "Catalog item": "catalog.not_found.item"}.get(
        resource,
        "api.request_failed",
    )
    return AppError(404, "not_found", translate(key))


def _conflict(message_key: str) -> AppError:
    return AppError(409, "conflict", translate(message_key))


def _next_company_priority(db: Session) -> Decimal:
    highest_priority = db.scalar(select(func.max(Company.priority)))
    if highest_priority is None:
        return Decimal("1")
    return highest_priority.to_integral_value(rounding=ROUND_FLOOR) + Decimal("1")


def _validate_company_values(*, name: str | None = None, discount: Decimal | None = None, priority: Decimal | None = None) -> None:
    if name is not None and not name.strip():
        raise AppError(422, "validation_error", translate("catalog.company_name_blank"))
    if discount is not None and (
        not discount.is_finite() or discount < Decimal("0") or discount > Decimal("100")
    ):
        raise AppError(422, "validation_error", translate("catalog.discount_range"))
    if priority is not None and (
        not priority.is_finite()
        or priority <= Decimal("0")
        or priority >= Decimal("10000000000")
        or priority % Decimal("0.01") != 0
    ):
        raise AppError(422, "validation_error", translate("catalog.priority_invalid"))


def _validate_item_values(
    *, article_number: str | None = None, description: str | None = None,
    ean: str | None = None, netto_price: Decimal | None = None,
) -> None:
    for value, label_key in (
        (article_number, "catalog.label.article_number"),
        (description, "catalog.label.description"),
        (ean, "catalog.label.ean"),
    ):
        if value is not None and not value.strip():
            raise AppError(422, "validation_error", translate("catalog.field_blank", label=translate(label_key)))
    if netto_price is not None and (not netto_price.is_finite() or netto_price < Decimal("0")):
        raise AppError(422, "validation_error", translate("catalog.net_price_invalid"))


def _company_payload(db: Session, company: Company) -> dict:
    item_count = db.scalar(
        select(func.count(CatalogItem.id)).where(
            CatalogItem.company_id == company.id,
        )
    )
    return {
        "id": company.id,
        "name": company.name,
        "discount_percent": company.discount_percent,
        "priority": company.priority,
        "item_count": item_count or 0,
        "created_at": company.created_at,
        "updated_at": company.updated_at,
    }


def list_companies(db: Session) -> list[dict]:
    companies = db.scalars(
        select(Company).order_by(Company.priority, Company.created_at, Company.id)
    ).all()
    return [_company_payload(db, company) for company in companies]


def get_company(db: Session, company_id: uuid.UUID, *, for_update: bool = False) -> Company:
    # Serialize catalog writes for a supplier so deletion and reimport agree on its identity keys.
    company = db.get(Company, company_id, with_for_update=for_update)
    if company is None:
        raise _not_found("Company")
    return company


def list_company_items(db: Session, company_id: uuid.UUID) -> list[CatalogItem]:
    get_company(db, company_id)
    statement = select(CatalogItem).where(CatalogItem.company_id == company_id)
    return list(db.scalars(statement.order_by(CatalogItem.description, CatalogItem.id)).all())


def create_company(db: Session, payload: CompanyCreate) -> dict:
    priority = payload.priority if payload.priority is not None else _next_company_priority(db)
    _validate_company_values(
        name=payload.name,
        discount=payload.discount_percent,
        priority=priority,
    )
    company = Company(
        name=payload.name.strip(),
        discount_percent=payload.discount_percent,
        priority=priority,
    )
    db.add(company)
    try:
        db.flush()
        db.commit()
        db.refresh(company)
    except IntegrityError as exc:
        db.rollback()
        if _is_priority_conflict(exc):
            raise _conflict("catalog.priority_duplicate") from exc
        raise _conflict("catalog.conflict.company") from exc
    except SQLAlchemyError:
        db.rollback()
        raise
    return _company_payload(db, company)


def update_company(db: Session, company_id: uuid.UUID, payload: CompanyPatch) -> dict:
    company = get_company(db, company_id)
    updates = payload.model_dump(exclude_unset=True, by_alias=False)
    if any(value is None for value in updates.values()):
        raise AppError(422, "validation_error", translate("catalog.company_fields_null"))
    if "name" in updates:
        updates["name"] = updates["name"].strip()
    _validate_company_values(
        name=updates.get("name"),
        discount=updates.get("discount_percent"),
        priority=updates.get("priority"),
    )
    for field, value in updates.items():
        setattr(company, field, value)
    try:
        db.flush()
        db.commit()
        db.refresh(company)
    except IntegrityError as exc:
        db.rollback()
        if _is_priority_conflict(exc):
            raise _conflict("catalog.priority_duplicate") from exc
        raise _conflict("catalog.conflict.company") from exc
    except SQLAlchemyError:
        db.rollback()
        raise
    return _company_payload(db, company)


def _retire_catalog_items(db: Session, condition: ColumnElement[bool]) -> None:
    retired = RetiredCatalogItemIdentity
    items = select(
        CatalogItem.company_id, CatalogItem.article_number, CatalogItem.ean,
        func.coalesce(CatalogItem.previous_inventory_item_id, CatalogItem.id),
    ).where(condition)
    # Prefer the latest inventory identity if an in-place edit reused a retired key.
    db.execute(delete(retired).where(items.where(
        CatalogItem.company_id == retired.company_id,
        CatalogItem.article_number == retired.article_number,
        CatalogItem.ean == retired.ean,
    ).exists()).execution_options(synchronize_session=False))
    db.execute(insert(retired).from_select(
        ["company_id", "article_number", "ean", "inventory_item_id"], items,
    ))
    db.execute(delete(CatalogItem).where(condition))


def permanently_delete_company_items(db: Session, company_id: uuid.UUID) -> None:
    try:
        get_company(db, company_id, for_update=True)
        _retire_catalog_items(db, CatalogItem.company_id == company_id)
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise


def permanently_delete_company(db: Session, company_id: uuid.UUID) -> None:
    try:
        company = get_company(db, company_id, for_update=True)
        db.execute(delete(CatalogItem).where(CatalogItem.company_id == company_id))
        db.delete(company)
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise


def _assert_item_unique(
    db: Session,
    *, company_id: uuid.UUID,
    article_number: str,
    ean: str,
    exclude_id: uuid.UUID | None = None,
) -> None:
    statement = select(CatalogItem).where(CatalogItem.company_id == company_id)
    if exclude_id is not None:
        statement = statement.where(CatalogItem.id != exclude_id)
    if db.scalar(statement.where(CatalogItem.article_number == article_number)) is not None:
        raise _conflict("catalog.conflict.article")
    if db.scalar(statement.where(CatalogItem.ean == ean)) is not None:
        raise _conflict("catalog.conflict.ean")


def new_catalog_item(
    db: Session, *, company_id: uuid.UUID, article_number: str,
    description: str, ean: str, netto_price: Decimal,
) -> CatalogItem:
    """Create a fresh catalog row, reusing only the retired inventory identity."""
    retired = db.get(RetiredCatalogItemIdentity, (company_id, article_number, ean))
    item = CatalogItem(
        company_id=company_id,
        article_number=article_number,
        description=description,
        ean=ean,
        netto_price=netto_price,
        previous_inventory_item_id=retired.inventory_item_id if retired else None,
    )
    db.add(item)
    if retired is not None:
        db.delete(retired)
    return item


def create_catalog_item(
    db: Session, company_id: uuid.UUID, payload: CatalogItemCreate
) -> CatalogItem:
    get_company(db, company_id, for_update=True)
    _validate_item_values(
        article_number=payload.article_number,
        description=payload.description,
        ean=payload.ean,
        netto_price=payload.netto_price,
    )
    _assert_item_unique(
        db,
        company_id=company_id,
        article_number=payload.article_number,
        ean=payload.ean,
    )
    try:
        item = new_catalog_item(
            db,
            company_id=company_id,
            article_number=payload.article_number,
            description=payload.description,
            ean=payload.ean,
            netto_price=payload.netto_price,
        )
        db.flush()
        db.commit()
        db.refresh(item)
    except IntegrityError as exc:
        db.rollback()
        raise _conflict("catalog.conflict.article_or_ean") from exc
    except SQLAlchemyError:
        db.rollback()
        raise
    return item


def _get_item_for_write(db: Session, item_id: uuid.UUID) -> CatalogItem:
    company_id = db.scalar(select(CatalogItem.company_id).where(CatalogItem.id == item_id))
    if company_id is None or db.get(Company, company_id, with_for_update=True) is None:
        raise _not_found("Catalog item")
    item = db.get(CatalogItem, item_id, populate_existing=True)
    if item is None:
        raise _not_found("Catalog item")
    return item


def update_catalog_item(
    db: Session, item_id: uuid.UUID, payload: CatalogItemPatch
) -> CatalogItem:
    item = _get_item_for_write(db, item_id)
    updates = payload.model_dump(exclude_unset=True, by_alias=False)
    if any(value is None for value in updates.values()):
        raise AppError(422, "validation_error", translate("catalog.item_fields_null"))
    _validate_item_values(
        article_number=updates.get("article_number"),
        description=updates.get("description"),
        ean=updates.get("ean"),
        netto_price=updates.get("netto_price"),
    )
    article_number = updates.get("article_number", item.article_number)
    ean = updates.get("ean", item.ean)
    if "article_number" in updates or "ean" in updates:
        _assert_item_unique(
            db,
            company_id=item.company_id,
            article_number=article_number,
            ean=ean,
            exclude_id=item.id,
        )
    for field, value in updates.items():
        setattr(item, field, value)
    try:
        db.flush()
        db.commit()
        db.refresh(item)
    except IntegrityError as exc:
        db.rollback()
        raise _conflict("catalog.conflict.article_or_ean") from exc
    except SQLAlchemyError:
        db.rollback()
        raise
    return item


def permanently_delete_catalog_item(db: Session, item_id: uuid.UUID) -> None:
    try:
        _get_item_for_write(db, item_id)
        _retire_catalog_items(db, CatalogItem.id == item_id)
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise


def _is_priority_conflict(exc: IntegrityError) -> bool:
    return "uq_companies_priority" in str(exc.orig) or "companies.priority" in str(exc.orig)
