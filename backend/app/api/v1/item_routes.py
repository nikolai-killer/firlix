import uuid

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.auth import require_authenticated_operator, require_csrf
from app.db.engine import get_db
from app.schemas.catalog import CatalogItemPatch, CatalogItemResponse, DuplicateEanCountResponse
from app.services.catalog import count_duplicate_eans, permanently_delete_catalog_item, update_catalog_item

router = APIRouter(dependencies=[Depends(require_authenticated_operator)])


@router.get("/catalog/duplicate-ean-count", response_model=DuplicateEanCountResponse)
def get_duplicate_ean_count(db: Session = Depends(get_db)):
    return {"duplicate_ean_count": count_duplicate_eans(db)}


@router.patch("/items/{item_id}", response_model=CatalogItemResponse)
def patch_item(
    item_id: uuid.UUID,
    payload: CatalogItemPatch,
    db: Session = Depends(get_db),
    _csrf: None = Depends(require_csrf),
):
    return update_catalog_item(db, item_id, payload)


@router.delete(
    "/items/{item_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_item(
    item_id: uuid.UUID,
    db: Session = Depends(get_db),
    _csrf: None = Depends(require_csrf),
):
    permanently_delete_catalog_item(db, item_id)
    return None
