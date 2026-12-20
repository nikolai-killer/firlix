"""Host, origin, and reverse-proxy checks for the public API boundary."""

import ipaddress
from urllib.parse import urlsplit

from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.config import Settings
from app.core.localization import translate


class ConfiguredBoundaryMiddleware:
    def __init__(self, app: ASGIApp, settings: Settings):
        self.app = app
        self.api_host = (urlsplit(settings.public_api_url).hostname or "").lower()
        self.frontend_origin = settings.public_frontend_url.rstrip("/")
        self.networks = []
        for entry in settings.trusted_proxy_cidrs.split(","):
            entry = entry.strip()
            if entry:
                self.networks.append(ipaddress.ip_network(entry, strict=False))

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        headers = {key.lower(): value for key, value in scope.get("headers", [])}
        try:
            host_header = (urlsplit("//" + headers.get(b"host", b"").decode("latin-1")).hostname or "").lower()
        except ValueError:
            host_header = ""
        if host_header != self.api_host:
            await JSONResponse(status_code=400, content={"code": "invalid_host", "message": translate("boundary.invalid_host"), "details": None})(scope, receive, send)
            return

        client = scope.get("client")
        if client and self._is_trusted_proxy(client[0]):
            proto = headers.get(b"x-forwarded-proto", b"").decode("latin-1").split(",", 1)[0].strip().lower()
            if proto in {"http", "https"}:
                scope["scheme"] = proto
            forwarded_for = headers.get(b"x-forwarded-for", b"").decode("latin-1").split(",", 1)[0].strip()
            if forwarded_for:
                try:
                    ipaddress.ip_address(forwarded_for)
                    scope["client"] = (forwarded_for, client[1])
                except ValueError:
                    pass

        if scope.get("method", "GET").upper() in {"POST", "PUT", "PATCH", "DELETE"}:
            origin = headers.get(b"origin", b"").decode("latin-1").rstrip("/")
            if origin != self.frontend_origin:
                await JSONResponse(status_code=403, content={"code": "origin_forbidden", "message": translate("boundary.origin_forbidden"), "details": None})(scope, receive, send)
                return

        await self.app(scope, receive, send)

    def _is_trusted_proxy(self, address: str) -> bool:
        try:
            parsed = ipaddress.ip_address(address)
            return any(parsed in network for network in self.networks)
        except ValueError:
            return False
