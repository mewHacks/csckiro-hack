"""Start the stdio adapter for Claude Desktop with a gateway-scoped credential."""

import os
import sys
from pathlib import Path

from dotenv import dotenv_values


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    token = os.environ.get("TOOLPRINT_TOKEN") or dotenv_values(
        root / ".demo" / "gateway.env"
    ).get("TOOLPRINT_TOKEN")
    if not token:
        sys.exit("Set TOOLPRINT_TOKEN in .demo/gateway.env or in the environment.")
    proxy = Path(sys.executable).with_name("mcp-proxy")
    os.environ["API_ACCESS_TOKEN"] = token
    os.execv(proxy, [str(proxy), "--transport", "streamablehttp", os.environ["TOOLPRINT_MCP_URL"]])
