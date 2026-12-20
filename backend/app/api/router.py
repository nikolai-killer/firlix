from fastapi import APIRouter

from app.api.health import router as health_router
from app.api.v1.auth import router as auth_router
from app.api.v1.company_routes import router as company_router
from app.api.v1.export_routes import router as export_router
from app.api.v1.import_routes import router as import_router
from app.api.v1.item_routes import router as item_router
from app.api.v1.item_summary_routes import router as item_summary_router
from app.api.v1.preferences import router as preferences_router
from app.api.v1.scan_routes import router as scan_router
from app.api.v1.session_routes import router as sessions_router

api_router = APIRouter(prefix="/api/v1")
for feature_router in (
    health_router,
    auth_router,
    sessions_router,
    company_router,
    item_router,
    import_router,
    scan_router,
    item_summary_router,
    preferences_router,
    export_router,
):
    api_router.include_router(feature_router)
