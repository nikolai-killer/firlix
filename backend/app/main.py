from contextlib import asynccontextmanager
from collections.abc import AsyncIterator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.core.config import Settings, get_settings
from app.core.errors import install_error_handlers
from app.core.localization import RequestLocaleMiddleware
from app.core.security_boundary import ConfiguredBoundaryMiddleware
from app.db.readiness import database_is_ready


def create_app(settings: Settings | None = None) -> FastAPI:
    runtime_settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        if not database_is_ready():
            raise RuntimeError("PostgreSQL is not ready; refusing to serve requests")
        yield

    application = FastAPI(
        title="Firlix API",
        version="0.1.0",
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
        lifespan=lifespan,
    )
    application.state.settings = runtime_settings
    application.include_router(api_router)
    install_error_handlers(application)
    application.add_middleware(ConfiguredBoundaryMiddleware, settings=runtime_settings)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=[runtime_settings.public_frontend_url.rstrip("/")],
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "X-CSRF-Token", "X-Request-ID", "Accept-Language"],
        expose_headers=["Content-Disposition"],
        max_age=600,
    )
    application.add_middleware(RequestLocaleMiddleware)
    return application


app = create_app()
