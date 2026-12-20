from decimal import Decimal
import uuid

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.models import CatalogItem, Company
from app.schemas.catalog import CatalogItemCreate, CatalogItemPatch, CompanyCreate, CompanyPatch


def _not_found(resource: str) -> AppError:
    return AppError(404, "not_found", f"{resource} was not found.")


def _conflict(message: str) -> AppError:
    return AppError(409, "conflict", message)


def _validate_company_values(*, name: str | None = None, discount: Decimal | None = None, priority: Decimal | None = None) -> None:
    if name is not None and not name.strip():
        raise AppError(422, "validation_error", "Company name must not be blank.")
    if discount is not None and (
        not discount.is_finite() or discount < Decimal("0") or discount > Decimal("100")
    ):
        raise AppError(422, "validation_error", "Discount must be between 0 and 100.")
    if priority is not None and (
        not priority.is_finite()
        or priority <= Decimal("-10000000000")
        or priority >= Decimal("10000000000")
    ):
        raise AppError(422, "validation_error", "Priority must be a finite numeric value.")


def _validate_item_values(
    *, article_number: str | None = None, description: str | None = None,
    ean: str | None = None, netto_price: Decimal | None = None,
) -> None:
    for value, label in (
        (article_number, "Article number"),
        (description, "Description"),
        (ean, "EAN"),
    ):
        if value is not None and not value.strip():
            raise AppError(422, "validation_error", f"{label} must not be blank.")
    if netto_price is not None and (not netto_price.is_finite() or netto_price < Decimal("0")):
        raise AppError(422, "validation_error", "Net price must be a nonnegative finite decimal.")


def _company_payload(db: Session, company: Company) -> dict:
    active_item_count = db.scalar(
        select(func.count(CatalogItem.id)).where(
            CatalogItem.company_id == company.id,
            CatalogItem.is_active.is_(True),
        )
    )
    return {
        "id": company.id,
        "name": company.name,
        "discount_percent": company.discount_percent,
        "priority": company.priority,
        "is_active": company.is_active,
        "item_count": active_item_count or 0,
        "created_at": company.created_at,
        "updated_at": company.updated_at,
    }


def list_companies(db: Session) -> list[dict]:
    companies = db.scalars(
        select(Company).order_by(func.lower(Company.name), Company.created_at, Company.id)
    ).all()
    return [_company_payload(db, company) for company in companies]


def get_company(db: Session, company_id: uuid.UUID, *, active_only: bool = False) -> Company:
    company = db.get(Company, company_id)
    if company is None or (active_only and not company.is_active):
        raise _not_found("Company")
    return company


def list_company_items(
    db: Session, company_id: uuid.UUID, *, include_inactive: bool = False
) -> list[CatalogItem]:
    get_company(db, company_id)
    statement = select(CatalogItem).where(CatalogItem.company_id == company_id)
    if not include_inactive:
        statement = statement.where(CatalogItem.is_active.is_(True))
    return list(db.scalars(statement.order_by(CatalogItem.description, CatalogItem.id)).all())


def create_company(db: Session, payload: CompanyCreate) -> dict:
    _validate_company_values(
        name=payload.name,
        discount=payload.discount_percent,
        priority=payload.priority,
    )
    company = Company(
        name=payload.name.strip(),
        discount_percent=payload.discount_percent,
        priority=payload.priority,
        is_active=True,
    )
    db.add(company)
    try:
        db.flush()
        db.commit()
        db.refresh(company)
    except IntegrityError as exc:
        db.rollback()
        raise _conflict("The company conflicts with an existing catalog record.") from exc
    except SQLAlchemyError:
        db.rollback()
        raise
    return _company_payload(db, company)


def update_company(db: Session, company_id: uuid.UUID, payload: CompanyPatch) -> dict:
    company = get_company(db, company_id)
    updates = payload.model_dump(exclude_unset=True, by_alias=False)
    if any(value is None for value in updates.values()):
        raise AppError(422, "validation_error", "Company fields cannot be null.")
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
        raise _conflict("The company conflicts with an existing catalog record.") from exc
    except SQLAlchemyError:
        db.rollback()
        raise
    return _company_payload(db, company)


def deactivate_company(db: Session, company_id: uuid.UUID) -> dict:
    company = get_company(db, company_id)
    company.is_active = False
    try:
        db.flush()
        db.commit()
        db.refresh(company)
    except SQLAlchemyError:
        db.rollback()
        raise
    return _company_payload(db, company)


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
        raise _conflict("Article number is already used by this company.")
    if db.scalar(statement.where(CatalogItem.ean == ean)) is not None:
        raise _conflict("EAN is already used by this company.")


def create_catalog_item(
    db: Session, company_id: uuid.UUID, payload: CatalogItemCreate
) -> CatalogItem:
    get_company(db, company_id)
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
    item = CatalogItem(
        company_id=company_id,
        article_number=payload.article_number,
        description=payload.description,
        ean=payload.ean,
        netto_price=payload.netto_price,
        is_active=True,
    )
    db.add(item)
    try:
        db.flush()
        db.commit()
        db.refresh(item)
    except IntegrityError as exc:
        db.rollback()
        raise _conflict("Article number or EAN is already used by this company.") from exc
    except SQLAlchemyError:
        db.rollback()
        raise
    return item


def update_catalog_item(
    db: Session, item_id: uuid.UUID, payload: CatalogItemPatch
) -> CatalogItem:
    item = db.get(CatalogItem, item_id)
    if item is None:
        raise _not_found("Catalog item")
    updates = payload.model_dump(exclude_unset=True, by_alias=False)
    if any(value is None for value in updates.values()):
        raise AppError(422, "validation_error", "Catalog item fields cannot be null.")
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
        raise _conflict("Article number or EAN is already used by this company.") from exc
    except SQLAlchemyError:
        db.rollback()
        raise
    return item


def deactivate_catalog_item(db: Session, item_id: uuid.UUID) -> CatalogItem:
    item = db.get(CatalogItem, item_id)
    if item is None:
        raise _not_found("Catalog item")
    item.is_active = False
    try:
        db.flush()
        db.commit()
        db.refresh(item)
    except SQLAlchemyError:
        db.rollback()
        raise
    return item
