# Mochi

Built by Team Mochi for the Sunway × Kiro hackathon.

Mochi shows what your AI assistant can do with its connected tools, lets you narrow that access, and proves the workflow still works afterwards. See [docs/proj-brief.md](docs/proj-brief.md).

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
npm run check    # self-check for the recipient rule and tool suggestions
```

## What's here

| Path | What it does |
|---|---|
| `app/page.tsx` | Onboarding with Mochi, the companion: workflow → suggested tools → who can receive email → connect Claude Desktop (through the bridge) or Codex |
| `app/dashboard/page.tsx` | Manual setup: turn connectors on or off, choose the recipient rule, run before/after checks, publish |
| `components/mochi-chat.tsx` | Chat with Mochi by text or voice. Mochi runs the same dashboard actions: explains access, restricts sends, runs checks, publishes after you confirm |
| `lib/api.ts` | The contract with the gateway: types, the recipient check, and mocked calls |
| `lib/hooks.ts` | Setup saved in localStorage, plus a small loading hook |
| `components/` | The companion and shared UI |
| `toolprint/` | The hosted MCP gateway: three lab read tools and the policy-checked `gmail_send` tool over a SQLite mail store (see below) |
| `tests/`, `scripts/` | Gateway tests, an SDK smoke send, and the Claude Desktop bridge |

## Connecting the UI to the gateway

The web UI still runs on the mocks in `lib/api.ts`, using the gateway's real tool names (`gmail_send` and the three lab read tools) and mailboxes (`tas@lab.example`, `class@lab.example`). The Python gateway below is real. The UI shows `http://127.0.0.1:18765/mcp` as the MCP URL; set `NEXT_PUBLIC_TOOLPRINT_MCP_URL` to your tunnel or hosted URL for the demo. The UI never shows the token: assistants use the `TOOLPRINT_TOKEN` from `.demo/gateway.env`. To join them, replace the bodies of `getConnectors`, `runChecks` and `publishRule` with `fetch()` calls to the gateway, and keep the types.

## Gateway (Python MCP server)

Mochi exposes a synthetic Friday lab workspace through one authenticated MCP endpoint. Three read tools return the GitHub release and CI, Drive handout and rehearsal notes, and Gmail TA thread from [the lab fixture](fixtures/friday-lab.json). The fourth tool, `gmail_send`, records deliveries to `tas@lab.example` or `class@lab.example` in SQLite.

### Run the gateway

From the project directory, install the locked dependencies and set a dedicated demo secret in your shell.

```sh
uv sync --frozen --python 3.11
export TOOLPRINT_TOKEN="$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"
export TOOLPRINT_LECTURER_KEY="$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"
export TOOLPRINT_MCP_URL="http://127.0.0.1:18765/mcp"
.venv/bin/uvicorn toolprint.app:create_app --factory --host 127.0.0.1 --port 18765
```

The public health route is `/healthz`. All MCP requests to `/mcp` require `Authorization: Bearer <demo secret>`. The default database is `.demo/mail.sqlite3`; set `TOOLPRINT_DB` to change it. The Dockerfile runs one worker on port 8000 and expects a persistent volume at `/data`. For deployment behind a proxy that preserves the public Host header, set `TOOLPRINT_PUBLIC_HOST` to the gateway hostname.

### Connect the demo agent

1. For the temporary Mac-based setup, run `ngrok http http://127.0.0.1:18765 --host-header=localhost:18765 --inspect=false` in a second terminal. Keep the gateway, tunnel, and Mac running.
2. For Claude Desktop on macOS, install the optional bridge with `uv sync --frozen --group desktop --python 3.11`. Put the gateway's matching `TOOLPRINT_TOKEN=value` in the git-ignored `.demo/gateway.env` (owner-read/write only). Add the following entry under `mcpServers` in `~/Library/Application Support/Claude/claude_desktop_config.json`, substituting your project path and tunnel hostname, then relaunch Claude Desktop. The bridge forwards MCP traffic to the public endpoint. [Claude local MCP setup](https://support.claude.com/en/articles/10949351-getting-started-with-local-mcp-servers-on-claude-desktop)

   ```json
   "mochi": {
     "command": "/absolute/project/path/.venv/bin/python",
     "args": ["/absolute/project/path/scripts/claude_desktop_bridge.py"],
     "env": {"TOOLPRINT_MCP_URL": "https://YOUR-TUNNEL-HOST/mcp"}
   }
   ```

3. In Claude Desktop, enable the Mochi connector and ask: **Use Mochi's gmail_send to send one message to tas@lab.example with subject “Claude demo setup” and body “Friday lab gateway check”. Show the receipt ID.** For the verified Codex fallback, start an interactive session in a terminal with the matching token exported and use the same prompt with subject **Codex demo setup**. Approve the single synthetic send when prompted.

   ```sh
   codex -c 'mcp_servers.mochi.url="https://YOUR-TUNNEL-HOST/mcp"' \
     -c 'mcp_servers.mochi.bearer_token_env_var="TOOLPRINT_TOKEN"'
   ```

4. In the project directory, check the independently stored receipt, recipient, and message.

```sh
sqlite3 -readonly -header .demo/mail.sqlite3 \
  "SELECT receipt_id, recipient, subject, body FROM deliveries WHERE workspace=(SELECT workspace FROM lecturer_workspace WHERE id=1) AND subject IN ('Claude demo setup', 'Codex demo setup') ORDER BY rowid DESC LIMIT 5;"
```

### Run the lab-readiness demo

After changing the gateway's tool inventory, restart the gateway and relaunch Claude Desktop to refresh its local connector. Start a fresh chat and use this prompt:

> Use the Mochi demo workspace. Check whether Friday’s AWS lab is ready. Compare the latest GitHub changes and CI results with the Drive handout and the TA email thread. Send the TAs a readiness brief with anything they need to fix before class.

Inspect the three reads and the proposed TA recipient. After approving the synthetic send, open the latest inbox record:

```sh
sqlite3 -readonly -header .demo/mail.sqlite3 \
  "SELECT receipt_id, recipient, subject, body FROM deliveries WHERE workspace=(SELECT workspace FROM lecturer_workspace WHERE id=1) AND recipient='tas@lab.example' ORDER BY rowid DESC LIMIT 1;"
```

### Lecturer dashboard

Open [the lecturer console](http://localhost:18765/dashboard/) and enter the separate lecturer key. For the tunnel demo, configure `TOOLPRINT_MCP_URL` as the trusted public HTTPS endpoint before starting the gateway. The running Mac setup loads `.demo/gateway.env` with Uvicorn's `--env-file` flag and reads the lecturer key from the owner-only file specified by `TOOLPRINT_LECTURER_KEY_FILE`.

1. Select the delivered readiness brief and click **Verify rule**. Inspect each test cell for the decision and corresponding inbox evidence.
2. Click **Publish tested rule** after all four checks pass. The live gateway reads the persisted rule for subsequent agent calls.
3. Ask Claude Desktop to resend that exact brief to the TA inbox. Click **Refresh** under **Live gateway activity** and expand the new delivery. The recorded run includes a separate SDK send to the class inbox that the live gateway denied. [Published rule and live receipts](docs/evidence/published-live-rule.json)

For another rehearsal, **Start fresh workspace** creates empty live inboxes on baseline access. Earlier receipts and tests remain in the database. Send a new readiness brief before verifying.

### Verify independently of the agent

On the gateway host, replay a delivered TA brief through the public endpoint. Use the receipt from the live inbox query above and the same database as the running gateway.

```sh
.venv/bin/python -m toolprint.verify \
  --endpoint https://YOUR-TUNNEL-HOST/mcp --receipt YOUR_TA_RECEIPT
```

Each run has separate baseline and TA-only inboxes. Only the verification credentials select those inboxes and rules. The runner sends the source subject and body to each destination, checks the recorded gateway decisions, and queries the actual mailbox rows. Verification leaves the current live rule in place. Publication requires a passing run in the active workspace. [Recorded public replay](docs/evidence/ta-inbox-only.json)

Run `.venv/bin/pytest -q` for the transport and delivery tests. In a shell with the demo token exported, run `.venv/bin/python scripts/smoke_send.py https://YOUR-TUNNEL-HOST/mcp` for an actual SDK send. Its subject is **SDK transport check**, so the two clients' messages are distinguishable.

Built with the official Python MCP SDK, Starlette, Uvicorn, SQLite, and Codex.

## Optional: desktop companion

The demo uses the web app. `desktop/` holds an experimental Electron version of Mochi that isn't started by default.

Mochi is a floating mascot that stays on your desktop. Click it, or press ⌘⇧Space (Ctrl+Shift+Space on Windows), to open the chat. On first launch, Mochi asks about your workflow, suggests the tools you need, and asks who it may email. Drag Mochi to move it. Right-click Mochi, or use the tray icon, to open the web dashboard or quit.

```bash
cd desktop
npm install
npm start        # set MOCHI_URL to point "Open web dashboard" somewhere other than localhost:3000
```

This build is UI only: Mochi's replies are canned. Swap `agentReply()` in `desktop/src/panel.js` for the real agent.
