"""Start the Mochi stdio bridge for Claude Desktop with a gateway-scoped credential."""

import os
import sys
from pathlib import Path

from dotenv import dotenv_values


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    token = os.environ.get("MOCHI_TOKEN") or dotenv_values(
        root / ".demo" / "gateway.env"
    ).get("MOCHI_TOKEN")
    if not token:
        sys.exit("Set MOCHI_TOKEN in .demo/gateway.env or in the environment.")
    proxy = Path(sys.executable).with_name("mcp-proxy")
    os.environ["API_ACCESS_TOKEN"] = token
    os.execv(proxy, [str(proxy), "--transport", "streamablehttp", os.environ["MOCHI_MCP_URL"]])
