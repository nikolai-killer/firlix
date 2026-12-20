import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.auth import require_authenticated_operator, require_csrf
from app.db.engine import get_db
from app.schemas.catalog import CatalogItemPatch, CatalogItemResponse
from app.services.catalog import deactivate_catalog_item, update_catalog_item

router = APIRouter(dependencies=[Depends(require_authenticated_operator)])


@router.patch("/items/{item_id}", response_model=CatalogItemResponse)
def patch_item(
    item_id: uuid.UUID,
    payload: CatalogItemPatch,
    db: Session = Depends(get_db),
    _csrf: None = Depends(require_csrf),
):
    return update_catalog_item(db, item_id, payload)


@router.delete("/items/{item_id}", response_model=CatalogItemResponse)
def delete_item(
    item_id: uuid.UUID,
    db: Session = Depends(get_db),
    _csrf: None = Depends(require_csrf),
):
    return deactivate_catalog_item(db, item_id)
