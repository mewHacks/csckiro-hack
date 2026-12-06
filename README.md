# Mochi

Built by Team Mochi for the Sunway × Kiro hackathon.

Mochi shows what your AI assistant can do with its connected tools, lets you narrow that access, and proves the workflow still works afterwards. See [docs/proj-brief.md](docs/proj-brief.md).

## Run the web app

Build the Mochi interface, then start the Python gateway below. The gateway serves the web build and MCP endpoint on the same port.

```sh
npm ci
npm run build
```

Open [Mochi](http://localhost:18765/) with the lecturer key. Onboarding, connection details, Mochi chat, and the live policy console share one project. Each project keeps its own workflow policy, preset state, verification history and mailboxes. Use **Change project** to create or select the active project for the MCP connection. The setup guide opens automatically for an empty project. **Demo Gmail** opens a separate read-only mail service page at `/demo/gmail/` using the same lecturer session. Each **Open inbox** link in the comparison selects the exact verification run, phase and recipient. Opening Demo Gmail from the header shows live mail.

The Dockerfile builds the web assets in a Node stage and serves them from the Python container. The browser uses same-origin lecturer APIs. Claude Desktop uses its separate MCP credential.

For UI development, start the Python gateway first, then run `npm run dev`. The Next.js development server forwards lecturer requests to port 18765. Set `MOCHI_DEV_GATEWAY` to use another local gateway.

## Gateway (Python MCP server)

Mochi exposes six mock connectors through one authenticated MCP endpoint. GitHub, Google Drive, and Gmail read from [the lab fixture](fixtures/friday-lab.json). Slack, Google Calendar, and Jira provide a lab channel, rehearsal schedule, and issue list. All six are enabled by default. The Gmail send tool records synthetic deliveries to `tas@lab.example` or `class@lab.example` in SQLite.

### Run the gateway

From the project directory, install the locked dependencies and set a dedicated demo secret in your shell.

```sh
uv sync --frozen --python 3.11
export MOCHI_TOKEN="$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"
export MOCHI_LECTURER_KEY="$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"
export MOCHI_MCP_URL="http://127.0.0.1:18765/mcp"
.venv/bin/uvicorn mochi.app:create_app --factory --host 127.0.0.1 --port 18765
```

The public health route is `/healthz`. All MCP requests to `/mcp` require `Authorization: Bearer <demo secret>`. The default database is `.demo/mail.sqlite3`; set `MOCHI_DB` to change it. The Dockerfile runs one worker on port 8000 and expects a persistent volume at `/data`. For deployment behind a proxy that preserves the public Host header, set `MOCHI_PUBLIC_HOST` to the gateway hostname.

If you’re upgrading an existing demo, update the gateway and client settings to the `MOCHI_` names shown here before restarting. Reuse your existing credential values and SQLite path.

### Enable the setup agent

Set `MOCHI_SETUP_MODEL` to a Chat Completions model that supports JSON mode. Set `MOCHI_SETUP_API_KEY` or `OPENAI_API_KEY` in the gateway environment. The default API base is `https://api.openai.com/v1`. Set `MOCHI_SETUP_API_BASE` to use an OpenAI-compatible service, including a local service that omits authentication. The model receives the setup conversation, tool descriptions, and available synthetic recipient addresses.

Restart the gateway after setting the model and key. In **Presets → New preset with Mochi**, type or dictate the preset name, tools, and restrictions. Review the transcript before sending it. The browser handles dictation and reads replies aloud for dictated requests. The setup model recommends permissions only for connectors and resources available in the demo workspace.

1. Tell Mochi what the assistant should do. For example, ask it to check the latest GitHub release and email a summary to the TAs. Answer any follow-up questions.
2. Review the proposed tools and email destinations. Click **Approve and apply** to replace the active project’s workflow policy. You can also ask for changes or dismiss the proposal.
3. Run the workflow in your connected assistant. The gateway lists the approved tools and rejects direct calls to excluded tools on subsequent requests. A client that caches tools may need to refresh its list to show the new access.

The **TA inbox only** preset can further restrict an approved workflow. Turning it off restores the workflow’s approved email destinations, or both lab inboxes for a project without an approved workflow. Verify the preset once before enabling it for the first time. The preset’s replay uses isolated test inboxes.

### Connect the demo agent

1. For the temporary Mac-based setup, run `ngrok http http://127.0.0.1:18765 --host-header=localhost:18765 --inspect=false` in a second terminal. Keep the gateway, tunnel, and Mac running.
2. For Claude Desktop on macOS, install the optional bridge with `uv sync --frozen --group desktop --python 3.11`. Put the gateway's matching `MOCHI_TOKEN=value` in the git-ignored `.demo/gateway.env` (owner-read/write only). Add the following entry under `mcpServers` in `~/Library/Application Support/Claude/claude_desktop_config.json`, substituting your project path and tunnel hostname, then relaunch Claude Desktop. The bridge forwards MCP traffic to the public endpoint. [Claude local MCP setup](https://support.claude.com/en/articles/10949351-getting-started-with-local-mcp-servers-on-claude-desktop)

   ```json
   "mochi": {
     "command": "/absolute/project/path/.venv/bin/python",
     "args": ["/absolute/project/path/scripts/mochi_desktop_bridge.py"],
     "env": {"MOCHI_MCP_URL": "https://YOUR-TUNNEL-HOST/mcp"}
   }
   ```

3. In Claude Desktop, enable the Mochi connector and ask: **Use Mochi's gmail_send to send one message to tas@lab.example with subject “Claude demo setup” and body “Friday lab gateway check”. Show the receipt ID.** For the verified Codex fallback, start an interactive session in a terminal with the matching token exported and use the same prompt with subject **Codex demo setup**. Approve the single synthetic send when prompted.

   ```sh
   codex -c 'mcp_servers.mochi.url="https://YOUR-TUNNEL-HOST/mcp"' \
     -c 'mcp_servers.mochi.bearer_token_env_var="MOCHI_TOKEN"'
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

Open [the lecturer console](http://localhost:18765/dashboard/) and enter the separate lecturer key. For the tunnel demo, configure `MOCHI_MCP_URL` as the trusted public HTTPS endpoint before starting the gateway. The running Mac setup loads `.demo/gateway.env` with Uvicorn's `--env-file` flag and reads the lecturer key from the owner-only file specified by `MOCHI_LECTURER_KEY_FILE`.

1. Select the delivered readiness brief and click **Verify rule**. Use **Open inbox** in each cell to inspect the corresponding mailbox.
2. Click **Publish and enable preset** after all four checks pass. The live gateway reads the persisted rule for subsequent agent calls.
3. Ask Claude Desktop to resend that exact brief to the TA inbox. Click **Refresh** under **Live gateway activity** and open the TA inbox to read the delivered message. The recorded run includes a separate SDK send to the class inbox that the live gateway denied. [Published rule and live receipts](docs/evidence/published-live-rule.json)

For another rehearsal, **Start rehearsal project** creates empty live inboxes on baseline access. Earlier receipts and tests remain in the database. Send a new readiness brief before verifying.

### Verify independently of the agent

On the gateway host, replay a delivered TA brief through the public endpoint. Use the receipt from the live inbox query above and the same database as the running gateway.

```sh
.venv/bin/python -m mochi.verify \
  --endpoint https://YOUR-TUNNEL-HOST/mcp --receipt YOUR_TA_RECEIPT
```

Each run has separate baseline and TA-only inboxes. Only the verification credentials select those inboxes and rules. The runner sends the source subject and body to each destination, checks the recorded gateway decisions, and queries the actual mailbox rows. Verification leaves the current live rule in place. Publication requires a passing run in the active project. [Recorded public replay](docs/evidence/ta-inbox-only.json)

Run `.venv/bin/pytest -q` for the transport and delivery tests. In a shell with the demo token exported, run `.venv/bin/python scripts/smoke_send.py https://YOUR-TUNNEL-HOST/mcp` for an actual SDK send. Its subject is **SDK transport check**, so the two clients' messages are distinguishable.

Built with the official Python MCP SDK, Starlette, Uvicorn, SQLite, and Codex.
