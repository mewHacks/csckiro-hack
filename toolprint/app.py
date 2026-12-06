import os
import secrets
from pathlib import Path

from starlette.datastructures import Headers
from starlette.responses import JSONResponse, RedirectResponse
from starlette.routing import Mount
from starlette.types import ASGIApp, Receive, Scope, Send

from toolprint.dashboard import create_dashboard
from toolprint.gateway import create_gateway
from toolprint.mail import MailStore


class DemoAccess:
    def __init__(self, app: ASGIApp, token: str, mail: MailStore):
        self.app = app
        self.mail = mail
        self.expected = f"Bearer {token}".encode()

    async def __call__(self, scope: Scope, receive: Receive, send: Send):
        if scope["type"] == "http":
            if scope["path"] in ("/", "/dashboard"):
                await RedirectResponse("/dashboard/")(scope, receive, send)
                return
            if scope["path"].startswith("/dashboard/"):
                await self.app(scope, receive, send)
                return
            if scope["path"] == "/healthz" and scope["method"] == "GET":
                await JSONResponse({"status": "ok"})(scope, receive, send)
                return
            header = Headers(scope=scope).get("authorization", "").encode()
            mail_scope = None
            if secrets.compare_digest(header, self.expected):
                mail_scope = self.mail.live_scope()
            elif header.startswith(b"Bearer "):
                mail_scope = self.mail.verification_scope(header[7:])
            if mail_scope is None:
                response = JSONResponse(
                    {"error": "A demo bearer token is required."}, status_code=401,
                    headers={"WWW-Authenticate": "Bearer"},
                )
                await response(scope, receive, send)
                return
            scope.setdefault("state", {})["mail_scope"] = mail_scope
        await self.app(scope, receive, send)


def create_app() -> ASGIApp:
    token = os.environ.get("TOOLPRINT_TOKEN")
    if not token or not token.strip():
        raise RuntimeError("Set TOOLPRINT_TOKEN before starting the gateway.")
    mail = MailStore(Path(os.getenv("TOOLPRINT_DB", ".demo/mail.sqlite3")))
    gateway = create_gateway(mail, os.getenv("TOOLPRINT_PUBLIC_HOST"))
    app = gateway.streamable_http_app()
    operator = os.getenv("TOOLPRINT_LECTURER_KEY")
    if not operator and os.getenv("TOOLPRINT_LECTURER_KEY_FILE"):
        operator = Path(os.environ["TOOLPRINT_LECTURER_KEY_FILE"]).read_text().strip()
    if operator:
        if operator == token:
            raise RuntimeError("Use separate agent and lecturer credentials.")
        endpoint = os.getenv("TOOLPRINT_MCP_URL", "http://127.0.0.1:8000/mcp")
        app.routes.insert(0, Mount("/dashboard", create_dashboard(mail, gateway, endpoint, operator)))
    return DemoAccess(app, token, mail)
