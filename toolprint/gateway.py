from mcp.server.fastmcp import FastMCP
from mcp.server.transport_security import TransportSecuritySettings

from toolprint.mail import MailStore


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

    @server.tool()
    def gmail_send(to: list[str], subject: str, body: str,
                   cc: list[str] | None = None, bcc: list[str] | None = None) -> dict:
        """Deliver a synthetic lab email. Use tas@lab.example or class@lab.example."""
        return mail.send(to, cc or [], bcc or [], subject, body)

    return server
