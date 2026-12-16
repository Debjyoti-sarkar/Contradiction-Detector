from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.staticfiles import StaticFiles

from app.config import settings
from app.routes.api import router
from app.services.gemini_extractor import GeminiExtractor
from app.services.review_store import ReviewStore

PROJECT_ROOT = Path(__file__).resolve().parents[2]
FRONTEND_DIST = PROJECT_ROOT / "frontend" / "dist"


class RequestBodyLimitMiddleware:
    def __init__(self, app: Any, max_bytes: int) -> None:
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope: dict, receive: Any, send: Any) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        content_length = next(
            (
                value
                for key, value in scope.get("headers", [])
                if key.lower() == b"content-length"
            ),
            None,
        )
        if content_length:
            try:
                declared_size = int(content_length)
            except ValueError:
                await self._reject(send, 400, "Invalid Content-Length header.")
                return
            if declared_size > self.max_bytes:
                await self._reject(send, 413, "Request body exceeds the allowed size.")
                return

        received = 0

        async def limited_receive() -> dict:
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > self.max_bytes:
                    raise _RequestTooLarge
            return message

        try:
            await self.app(scope, limited_receive, send)
        except _RequestTooLarge:
            await self._reject(send, 413, "Request body exceeds the allowed size.")

    async def _reject(self, send: Any, status: int, detail: str) -> None:
        body = json.dumps({"detail": detail}).encode("utf-8")
        await send(
            {
                "type": "http.response.start",
                "status": status,
                "headers": [
                    (b"content-type", b"application/json"),
                    (b"content-length", str(len(body)).encode("ascii")),
                    (b"cache-control", b"no-store"),
                ],
            }
        )
        await send({"type": "http.response.body", "body": body})


class _RequestTooLarge(Exception):
    pass


_APP_CSP = (
    b"default-src 'self'; base-uri 'none'; frame-ancestors 'none'; "
    b"form-action 'self'; object-src 'none'; img-src 'self' data: blob:; "
    b"style-src 'self' 'unsafe-inline'; font-src 'self' data:"
)
_DOCS_CSP = (
    b"default-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; "
    b"script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; "
    b"style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; "
    b"img-src 'self' data: https://fastapi.tiangolo.com"
)


def _csp_for(path: str) -> bytes:
    """Interactive API docs load Swagger/ReDoc assets from a CDN."""
    if path in ("/docs", "/redoc") or path.startswith("/docs/"):
        return _DOCS_CSP
    return _APP_CSP


class SecurityHeadersMiddleware:
    def __init__(self, app: Any) -> None:
        self.app = app

    async def __call__(self, scope: dict, receive: Any, send: Any) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def send_with_headers(message: dict) -> None:
            if message["type"] == "http.response.start":
                headers = list(message.get("headers", []))
                headers.extend(
                    [
                        (b"x-content-type-options", b"nosniff"),
                        (b"x-frame-options", b"DENY"),
                        (b"referrer-policy", b"no-referrer"),
                        (
                            b"permissions-policy",
                            b"camera=(), microphone=(), geolocation=()",
                        ),
                        (b"content-security-policy", _csp_for(scope.get("path", ""))),
                        (b"cross-origin-opener-policy", b"same-origin"),
                    ]
                )
                if scope.get("scheme") == "https":
                    headers.append(
                        (
                            b"strict-transport-security",
                            b"max-age=31536000; includeSubDomains",
                        )
                    )
                path = scope.get("path", "")
                if path.startswith("/api/"):
                    existing = {
                        key.lower()
                        for key, _ in headers
                    }
                    if b"cache-control" not in existing:
                        headers.append((b"cache-control", b"no-store"))
                elif path.startswith("/assets/"):
                    headers.append(
                        (b"cache-control", b"public, max-age=31536000, immutable")
                    )
                message["headers"] = headers
            await send(message)

        await self.app(scope, receive, send_with_headers)


app = FastAPI(
    title="Verity — Deposition Intelligence & Contradiction Review",
    version=settings.version,
    description=(
        "Investigative assistance for comparing deposition testimony. "
        "Machine-generated findings require human review."
    ),
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["Content-Type", "Accept"],
)
app.add_middleware(
    RequestBodyLimitMiddleware,
    max_bytes=settings.max_request_bytes,
)
app.add_middleware(SecurityHeadersMiddleware)
app.include_router(router)
app.state.extractor = GeminiExtractor()
app.state.review_store = ReviewStore(
    ttl_seconds=settings.review_store_ttl_seconds,
    max_items=settings.review_store_max_items,
)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    request: Request,
    exc: RequestValidationError,
) -> JSONResponse:
    errors = [
        {
            "loc": list(error.get("loc", ())),
            "msg": error.get("msg", "Invalid input."),
            "type": error.get("type", "validation_error"),
        }
        for error in exc.errors()
    ]
    return JSONResponse(
        status_code=422,
        content={"detail": errors},
        headers={"Cache-Control": "no-store"},
    )


if FRONTEND_DIST.is_dir():
    app.mount(
        "/",
        StaticFiles(directory=FRONTEND_DIST, html=True),
        name="frontend",
    )
