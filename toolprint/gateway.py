from mcp.server.fastmcp import Context, FastMCP
from mcp.server.fastmcp.exceptions import ToolError
from mcp.server.transport_security import TransportSecuritySettings

from toolprint.lab import register_lab_reads
from toolprint.mail import MailStore
from toolprint.policy import brief_digest, check_send


class ProjectGateway(FastMCP):
    async def catalog(self):
        return await super().list_tools()

    async def list_tools(self):
        scope = self.get_context().request_context.request.state.mail_scope
        tools = await self.catalog()
        return [tool for tool in tools if scope.tools is None or tool.name in scope.tools]

    async def call_tool(self, name, arguments):
        scope = self.get_context().request_context.request.state.mail_scope
        if scope.tools is not None and name not in scope.tools:
            raise ToolError("This tool is outside the project's approved workflow.")
        return await super().call_tool(name, arguments)


def create_gateway(mail: MailStore, public_host: str | None) -> ProjectGateway:
    hosts = ["127.0.0.1:*", "localhost:*", "[::1]:*"]
    if public_host:
        hosts.append(public_host)
    server = ProjectGateway(
        "Mochi Lab",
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
        recipients, reason = check_send(scope.policy, to, cc or [], bcc or [], scope.send_recipients)
        attempt = mail.record_decision(scope, recipients, brief_digest(subject, body), reason)
        if reason:
            raise ValueError(reason)
        return mail.deliver(scope.workspace, attempt, recipients, subject, body)

    return server
