"""Exercise discovery and one synthetic send using the official MCP client."""

import argparse
import asyncio
import json
import os

import httpx
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client


async def smoke_send(endpoint: str):
    headers = {"Authorization": "Bearer " + os.environ["TOOLPRINT_TOKEN"]}
    async with httpx.AsyncClient(headers=headers, timeout=20) as http:
        async with streamable_http_client(endpoint, http_client=http) as (reader, writer, _):
            async with ClientSession(reader, writer) as client:
                await client.initialize()
                listing = await client.list_tools()
                if "gmail_send" not in {tool.name for tool in listing.tools}:
                    raise RuntimeError("Gateway did not advertise gmail_send")
                result = await client.call_tool("gmail_send", {
                    "to": ["tas@lab.example"], "subject": "SDK transport check",
                    "body": "Synthetic message from the MCP SDK smoke test.",
                })
                if result.isError:
                    raise RuntimeError(result.content)
                receipt = json.loads(result.content[0].text)
                if not receipt["receipt_id"] or receipt["delivered_to"] != ["tas@lab.example"]:
                    raise RuntimeError("Unexpected delivery receipt")
                print(json.dumps(receipt))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("endpoint", help="Trusted ToolPrint MCP URL")
    asyncio.run(smoke_send(parser.parse_args().endpoint))
