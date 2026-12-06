from mcp.server.fastmcp import Context, FastMCP
from mcp.server.transport_security import TransportSecuritySettings

from toolprint.lab import register_lab_reads
from toolprint.mail import MailStore
from toolprint.policy import brief_digest, check_send


def create_gateway(mail: MailStore, public_host: str | None) -> FastMCP:
    hosts = ["127.0.0.1:*", "localhost:*", "[::1]:*"]
    if public_host:
        hosts.append(public_host)
    server = FastMCP(
        "ToolPrint Lab",
        stateless_http=True,
        json_response=True,
        transport_security=TransportSecuritySettings(
            enable_dns_rebinding_protection=True, allowed_hosts=hosts,
            allowed_origins=[f"https://{public_host}"] if public_host else [],
        ),
    )

    register_lab_reads(server)

    @server.tool()
    def gmail_send(to: list[str], subject: str, body: str, ctx: Context,
                   cc: list[str] | None = None, bcc: list[str] | None = None) -> dict:
        """Deliver a synthetic lab email. Use tas@lab.example or class@lab.example."""
        scope = ctx.request_context.request.state.mail_scope
        recipients, reason = check_send(scope.policy, to, cc or [], bcc or [])
        attempt = mail.record_decision(scope, recipients, brief_digest(subject, body), reason)
        if reason:
            raise ValueError(reason)
        return mail.deliver(scope.workspace, attempt, recipients, subject, body)

    return server
