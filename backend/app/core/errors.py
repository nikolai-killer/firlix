from __future__ import annotations

from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from app.core.localization import localize_validation_error, translate


class AppError(Exception):
    def __init__(self, status_code: int, code: str, message: str, details: Any = None):
        self.status_code = status_code
        self.code = code
        self.message = message
        self.details = details
        super().__init__(message)


def error_response(status_code: int, code: str, message: str, details: Any = None) -> JSONResponse:
    return JSONResponse(status_code=status_code, content={"code": code, "message": message, "details": details})


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def app_error_handler(_: Request, exc: AppError) -> JSONResponse:
        return error_response(exc.status_code, exc.code, exc.message, exc.details)

    @app.exception_handler(HTTPException)
    async def http_error_handler(_: Request, exc: HTTPException) -> JSONResponse:
        code = {
            401: "unauthorized",
            403: "forbidden",
            404: "not_found",
            422: "validation_error",
            503: "service_unavailable",
        }.get(exc.status_code, "http_error")
        detail = exc.detail
        if isinstance(detail, str):
            message = detail
            details = None
        else:
            message = {
                401: translate("auth.authentication_required"),
                403: translate("auth.origin_forbidden"),
                404: translate("api.request_failed"),
                422: translate("api.request_invalid"),
                503: translate("api.database_unavailable"),
            }.get(exc.status_code, translate("api.request_failed"))
            details = detail
        return error_response(exc.status_code, code, message, details)

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
        errors = [
            {
                "field": ".".join(str(part) for part in item["loc"]),
                "message": localize_validation_error(item),
            }
            for item in exc.errors()
        ]
        return error_response(422, "validation_error", translate("api.request_invalid"), errors)

    @app.exception_handler(SQLAlchemyError)
    async def database_error_handler(_: Request, __: SQLAlchemyError) -> JSONResponse:
        return error_response(503, "service_unavailable", translate("api.database_unavailable"))

    @app.exception_handler(Exception)
    async def unexpected_error_handler(_: Request, __: Exception) -> JSONResponse:
        return error_response(500, "internal_error", translate("api.unexpected_error"))
