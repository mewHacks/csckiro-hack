import os
import secrets
from pathlib import Path

from starlette.datastructures import Headers
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from toolprint.gateway import create_gateway
from toolprint.mail import MailStore


class DemoAccess:
    def __init__(self, app: ASGIApp, token: str):
        self.app = app
        self.expected = f"Bearer {token}".encode()

    async def __call__(self, scope: Scope, receive: Receive, send: Send):
        if scope["type"] == "http":
            if scope["path"] == "/healthz" and scope["method"] == "GET":
                await JSONResponse({"status": "ok"})(scope, receive, send)
                return
            header = Headers(scope=scope).get("authorization", "").encode()
            if not secrets.compare_digest(header, self.expected):
                response = JSONResponse(
                    {"error": "A demo bearer token is required."}, status_code=401,
                    headers={"WWW-Authenticate": "Bearer"},
                )
                await response(scope, receive, send)
                return
        await self.app(scope, receive, send)


def create_app() -> ASGIApp:
    token = os.environ.get("TOOLPRINT_TOKEN")
    if not token or not token.strip():
        raise RuntimeError("Set TOOLPRINT_TOKEN before starting the gateway.")
    mail = MailStore(Path(os.getenv("TOOLPRINT_DB", ".demo/mail.sqlite3")))
    gateway = create_gateway(mail, os.getenv("TOOLPRINT_PUBLIC_HOST"))
    return DemoAccess(gateway.streamable_http_app(), token)
