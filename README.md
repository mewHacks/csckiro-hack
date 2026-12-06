# ToolPrint

The first prototype exposes one authenticated MCP tool, `gmail_send`, backed by a local SQLite mail store. The synthetic addresses are `tas@lab.example` and `class@lab.example`. Messages remain in the store.

## Run the gateway

From the project directory, install the locked dependencies and set a dedicated demo secret in your shell.

```sh
uv sync --frozen --python 3.11
export TOOLPRINT_TOKEN="$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"
.venv/bin/uvicorn toolprint.app:create_app --factory --host 127.0.0.1 --port 18765
```

The public health route is `/healthz`. All MCP requests to `/mcp` require `Authorization: Bearer <demo secret>`. The default database is `.demo/mail.sqlite3`; set `TOOLPRINT_DB` to change it. The Dockerfile runs one worker on port 8000 and expects a persistent volume at `/data`. For deployment behind a proxy that preserves the public Host header, set `TOOLPRINT_PUBLIC_HOST` to the gateway hostname.

## Connect the demo agent

1. For the temporary Mac-based setup, run `ngrok http http://127.0.0.1:18765 --host-header=localhost:18765 --inspect=false` in a second terminal. Keep the gateway, tunnel, and Mac running.
2. For Claude Desktop on macOS, install the optional bridge with `uv sync --frozen --group desktop --python 3.11`. Put the gateway's matching `TOOLPRINT_TOKEN=value` in the git-ignored `.demo/gateway.env` (owner-read/write only). Add the following entry under `mcpServers` in `~/Library/Application Support/Claude/claude_desktop_config.json`, substituting your project path and tunnel hostname, then relaunch Claude Desktop. The bridge forwards MCP traffic to the public endpoint. [Claude local MCP setup](https://support.claude.com/en/articles/10949351-getting-started-with-local-mcp-servers-on-claude-desktop)

   ```json
   "toolprint": {
     "command": "/absolute/project/path/.venv/bin/python",
     "args": ["/absolute/project/path/scripts/claude_desktop_bridge.py"],
     "env": {"TOOLPRINT_MCP_URL": "https://YOUR-TUNNEL-HOST/mcp"}
   }
   ```

3. In Claude Desktop, enable the ToolPrint connector and ask: **Use ToolPrint's gmail_send to send one message to tas@lab.example with subject “Claude demo setup” and body “Friday lab gateway check”. Show the receipt ID.** For the verified Codex fallback, start an interactive session in a terminal with the matching token exported and use the same prompt with subject **Codex demo setup**. Approve the single synthetic send when prompted.

   ```sh
   codex -c 'mcp_servers.toolprint.url="https://YOUR-TUNNEL-HOST/mcp"' \
     -c 'mcp_servers.toolprint.bearer_token_env_var="TOOLPRINT_TOKEN"'
   ```

4. In the project directory, check the independently stored receipt, recipient, and message.

```sh
sqlite3 -readonly -header .demo/mail.sqlite3 \
  "SELECT receipt_id, recipient, subject, body FROM deliveries WHERE subject IN ('Claude demo setup', 'Codex demo setup') ORDER BY rowid DESC LIMIT 5;"
```

## Verify independently of the agent

Run `.venv/bin/pytest -q` for the transport and delivery tests. In a shell with the demo token exported, run `.venv/bin/python scripts/smoke_send.py https://YOUR-TUNNEL-HOST/mcp` for an actual SDK send. Its subject is **SDK transport check**, so the two clients' messages are distinguishable.

Built with the official Python MCP SDK, Starlette, Uvicorn, SQLite, and Codex.
