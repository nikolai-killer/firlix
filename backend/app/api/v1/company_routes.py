import uuid

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.core.auth import require_authenticated_operator, require_csrf
from app.db.engine import get_db
from app.schemas.catalog import (
    CatalogItemCreate,
    CatalogItemResponse,
    CompanyCreate,
    CompanyPatch,
    CompanyResponse,
)
from app.services.catalog import (
    create_catalog_item,
    create_company,
    list_companies,
    list_company_items,
    permanently_delete_company,
    permanently_delete_company_items,
    update_company,
)

router = APIRouter(dependencies=[Depends(require_authenticated_operator)])


@router.get("/companies", response_model=list[CompanyResponse])
def get_companies(db: Session = Depends(get_db)):
    return list_companies(db)


@router.post("/companies", response_model=CompanyResponse, status_code=status.HTTP_201_CREATED)
def post_company(
    payload: CompanyCreate,
    db: Session = Depends(get_db),
    _csrf: None = Depends(require_csrf),
):
    return create_company(db, payload)


@router.patch("/companies/{company_id}", response_model=CompanyResponse)
def patch_company(
    company_id: uuid.UUID,
    payload: CompanyPatch,
    db: Session = Depends(get_db),
    _csrf: None = Depends(require_csrf),
):
    return update_company(db, company_id, payload)


@router.delete(
    "/companies/{company_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_company(
    company_id: uuid.UUID,
    db: Session = Depends(get_db),
    _csrf: None = Depends(require_csrf),
) -> Response:
    permanently_delete_company(db, company_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/companies/{company_id}/items", response_model=list[CatalogItemResponse])
def get_company_items(
    company_id: uuid.UUID,
    db: Session = Depends(get_db),
):
    return list_company_items(db, company_id)


@router.delete("/companies/{company_id}/items", status_code=status.HTTP_204_NO_CONTENT)
def delete_company_items(
    company_id: uuid.UUID,
    db: Session = Depends(get_db),
    _csrf: None = Depends(require_csrf),
) -> Response:
    permanently_delete_company_items(db, company_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/companies/{company_id}/items",
    response_model=CatalogItemResponse,
    status_code=status.HTTP_201_CREATED,
)
def post_company_item(
    company_id: uuid.UUID,
    payload: CatalogItemCreate,
    db: Session = Depends(get_db),
    _csrf: None = Depends(require_csrf),
):
    return create_catalog_item(db, company_id, payload)
