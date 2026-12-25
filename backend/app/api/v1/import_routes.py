import uuid

from fastapi import APIRouter, Depends, File, UploadFile
from sqlalchemy.orm import Session

from app.core.auth import require_authenticated_operator, require_csrf
from app.db.engine import get_db
from app.schemas.catalog_import import (
    ImportCommitRequest,
    ImportCommitResponse,
    ImportPreviewResponse,
)
from app.services.catalog import count_other_supplier_eans, get_company
from app.services.import_parser import parse_import_csv
from app.services.imports import commit_import

router = APIRouter(dependencies=[Depends(require_authenticated_operator)])


@router.post(
    "/companies/{company_id}/imports/preview",
    response_model=ImportPreviewResponse,
)
async def preview_company_import(
    company_id: uuid.UUID,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    _csrf: None = Depends(require_csrf),
):
    get_company(db, company_id)
    parsed = parse_import_csv(await file.read())
    rows = []
    for outcome in parsed.rows:
        if outcome.item is not None:
            values = {
                "articleNumber": outcome.item.article_number,
                "description": outcome.item.description,
                "ean": outcome.item.ean,
                "nettoPrice": format(outcome.item.netto_price, "f"),
            }
        else:
            values = {
                "articleNumber": outcome.raw_values.get("Artikelnummer", ""),
                "description": outcome.raw_values.get("Artikelbezeichnung", ""),
                "ean": outcome.raw_values.get("EAN", ""),
                "nettoPrice": outcome.raw_values.get("Netto", ""),
            }
        accepted = outcome.valid and outcome.item is not None
        rows.append(
            {
                "line_number": outcome.line_number,
                "accepted": accepted,
                "values": values,
                "reason": "; ".join(outcome.errors) if outcome.errors else None,
            }
        )

    accepted_rows = parsed.accepted_rows
    return {
        "rows": rows,
        "accepted_count": len(accepted_rows),
        "rejected_count": len(rows) - len(accepted_rows),
        "ean_overlap_count": count_other_supplier_eans(db, company_id, {row.ean for row in accepted_rows}),
        "errors": parsed.errors,
    }


@router.post(
    "/companies/{company_id}/imports/commit",
    response_model=ImportCommitResponse,
)
def post_company_import(
    company_id: uuid.UUID,
    payload: ImportCommitRequest,
    db: Session = Depends(get_db),
    _csrf: None = Depends(require_csrf),
):
    return commit_import(db, company_id, payload.rows)
