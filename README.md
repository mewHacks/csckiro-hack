# Mochi

[![Live demo](https://img.shields.io/badge/Live_demo-Open_Mochi-7C3AED?style=for-the-badge)][demo]
[![Pitch deck](https://img.shields.io/badge/Pitch_deck-View_on_Canva-00C4CC?style=for-the-badge&logo=canva&logoColor=white)][deck]

**Mochi lets you limit what an AI assistant can do with its connected tools and test that the task still works before you publish the rule.**

Team LMAO Anything · Sunway × Kiro Cybersecurity Hackathon 2026

![Mochi hackathon project cover](docs/cover.png)

## The problem

A lecturer asks an AI assistant to check Friday’s AWS lab and email a readiness brief to the teaching assistants (TAs). The assistant needs to read GitHub, Drive and email to prepare the brief. With broad email permissions, it can also send the brief and its private notes to the entire class. Giving an assistant more permissions than its task requires creates a risk known as excessive agency.

## What the demo shows

The demo assistant compares GitHub changes and CI results with the Drive handout and the TA email thread. Its brief flags an outdated instruction in step 3 of the handout.

Mochi sits between the assistant and its tools as a Model Context Protocol (MCP) gateway. The lecturer can see which tools the assistant can use, approve the tools needed for a task, and limit email to the TA inbox. Before publishing the rule, Mochi replays the same brief under both policies and checks what actually reaches each test inbox.

| Test inbox | Before the rule | With **TA inbox only** |
| --- | --- | --- |
| Teaching assistants | Allowed · 1 delivery | **Allowed · 1 delivery** |
| Whole class | Allowed · 1 delivery | **Denied · 0 deliveries** |

**All four replay checks passed.** After publishing, Claude Desktop delivered the brief to the TAs with its subject and body intact. A separate send to the whole class through the live gateway was denied and recorded zero deliveries. The demo uses synthetic lab data and isolated SQLite inboxes. [Recorded replay](docs/evidence/ta-inbox-only.json) · [Recorded live run](docs/evidence/published-live-rule.json)

## Try the demo

Open the dashboard using the hosted lecturer key supplied by Team Mochi. You can also follow the [local setup](#run-locally) or review the recorded results above. [Live dashboard][demo] · [View-only pitch deck][deck]

1. In **Overview**, choose the AWS lab readiness brief under **Example email for this test**. If the list is empty, use **Set up the Friday lab** to connect Claude Desktop or Codex, copy the lab prompt into your assistant, approve the TA send, and select **Refresh delivered briefs**.
2. Click **Verify rule** and compare the TA and class rows under **Before and after**. Use **Open inbox** to inspect each test inbox.
3. If the rule has yet to be published and all four checks pass, click **Publish and enable preset**. Repeat the TA send with the rule on and look for the allowed delivery under **Live gateway activity**. The recorded live run also includes the denied class send.

## How Mochi works

- **Discover access.** See which connectors and tools are enabled, including tools that can send data, such as `gmail_send`.
- **Choose permissions.** Describe a workflow by text or voice. When configured, the setup model proposes a preset and the lecturer reviews and approves it.
- **Verify and enforce.** Compare gateway decisions with inbox deliveries before publishing the recipient rule. Once enabled, the gateway applies it to every To, Cc and Bcc address on email sent through Mochi.

![Architecture diagram showing the policy console, MCP gateway and isolated test inboxes](docs/arch-diagram.png)

The Next.js console manages presets and displays verification results. The Python gateway enforces permissions on MCP tool calls. The verifier replays the brief into isolated SQLite inboxes and checks the gateway’s decision, delivery count and message content. The prototype uses mock connectors with synthetic data for services such as GitHub, Drive and Gmail. The voice interface uses the browser’s Web Speech API.

## Who it’s for

Mochi starts with university labs and small teams that want to connect assistants to shared tools and control who receives their output. A verification report gives the person approving a rule a record of which actions were allowed and what was delivered.

The proposed pricing is a free plan with up to 10 presets and a USD 20/month Pro plan with unlimited presets. The team plans to start with university labs and explore distribution through cloud marketplaces.

<details>
<summary>Competitor comparison</summary>

![Team Mochi’s comparison of competitors by ease of use and personalization](docs/competitors.png)

Mochi’s approach combines conversation-based setup, recipient-level rules and a before-and-after inbox test. The chart reflects Team Mochi’s assessment. The links below describe the compared products.

| Product | Focus |
| --- | --- |
| [Microsoft Agent Governance Toolkit](https://github.com/microsoft/agent-governance-toolkit) | Policy checks on agent and MCP tool calls |
| [Cisco AI Defense](https://www.cisco.com/c/en/us/products/collateral/security/ai-defense/ai-defense-ds.html) | Enterprise MCP catalog and runtime protection |
| [IBM watsonx.governance](https://www.ibm.com/new/announcements/new-security-metrics-agent-monitoring-and-insights-in-watsonx-governance) | Enterprise agent monitoring and governance |
| [Check Point AI Agent Security](https://www.checkpoint.com/press-releases/check-point-acquires-lakera-to-deliver-end-to-end-ai-security-for-enterprises/) | Enterprise red teaming and runtime protection |
| [AgentWard](https://github.com/agentward-ai/agentward) | CLI and proxy with YAML policies for tool calls |
| [Permit MCP Gateway](https://docs.permit.io/permit-mcp-gateway/consent-service) | Gateway with per-server trust settings |

</details>

## Run locally

You’ll need **Node.js 20.9+**, **Python 3.11** and **[uv](https://docs.astral.sh/uv/)**.

### 1. Install and build

```sh
npm ci
npm run build
uv sync --frozen --python 3.11
```

### 2. Start the gateway and dashboard

Run these commands from the repository root. The gateway token is for the assistant. The lecturer key is for dashboard sign-in.

```sh
export MOCHI_TOKEN="$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"
export MOCHI_LECTURER_KEY="$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"
export MOCHI_MCP_URL="http://127.0.0.1:18765/mcp"
mkdir -p .demo
(umask 077; echo "MOCHI_TOKEN=$MOCHI_TOKEN" > .demo/gateway.env)
echo "Lecturer key: $MOCHI_LECTURER_KEY"
npm start
```

Open the [local dashboard](http://127.0.0.1:18765/dashboard/) and sign in with the lecturer key printed in your terminal.

For optional chat and voice preset suggestions, set `MOCHI_SETUP_MODEL` to a Chat Completions model with JSON mode and provide `OPENAI_API_KEY` or `MOCHI_SETUP_API_KEY` before starting the gateway. Set `MOCHI_SETUP_API_BASE` when using another OpenAI-compatible service. Then open **Presets → New preset with Mochi**.

### 3. Connect an assistant

<details>
<summary>Claude Desktop on macOS</summary>

1. Install the bridge with `uv sync --frozen --group desktop --python 3.11`.
2. Add the following entry under `mcpServers` in `~/Library/Application Support/Claude/claude_desktop_config.json`, replacing both project paths with your checkout path.

   ```json
   "mochi": {
     "command": "/absolute/project/path/.venv/bin/python",
     "args": ["/absolute/project/path/scripts/mochi_desktop_bridge.py"],
     "env": {"MOCHI_MCP_URL": "http://127.0.0.1:18765/mcp"}
   }
   ```

3. Restart Claude Desktop and enable the **mochi** connector.

</details>

<details>
<summary>Codex</summary>

Run this in a terminal where `MOCHI_TOKEN` is set to the same value as on the gateway.

```sh
codex -c 'mcp_servers.mochi.url="http://127.0.0.1:18765/mcp"' \
  -c 'mcp_servers.mochi.bearer_token_env_var="MOCHI_TOKEN"'
```

</details>

Follow the [demo walkthrough](#try-the-demo) in your local dashboard. To repeat it with empty inboxes and baseline permissions, open **Start a new rehearsal** and select **Start rehearsal project**.

<details>
<summary>Developer checks and deployment options</summary>

```sh
.venv/bin/pytest -q
npm run lint
npm run check
```

- **Code.** `app/` and `components/` contain the web interface. `mochi/gateway.py` and `mochi/policy.py` enforce permissions, `mochi/verify.py` runs the replay, and `mochi/mail.py` stores inbox deliveries. `fixtures/` contains the synthetic lab data.
- **Docker.** The Dockerfile builds the web app and serves it with the gateway on port 8000. Mount a volume at `/data` for the database.
- **Public demo.** For an ngrok tunnel, run `ngrok http http://127.0.0.1:18765 --host-header=localhost:18765 --inspect=false`. Use the resulting HTTPS URL with `/mcp` appended for `MOCHI_MCP_URL` and the assistant connection.
- **UI development.** Start the gateway, then run `npm run dev`. It forwards requests to port 18765 by default. Override it with `MOCHI_DEV_GATEWAY`.
- **Command-line verification.** Run `.venv/bin/python -m mochi.verify --endpoint YOUR_MCP_URL --receipt YOUR_TA_RECEIPT`.
- **SDK smoke test.** Run `.venv/bin/python scripts/smoke_send.py YOUR_MCP_URL`.
- **Storage.** The default database is `.demo/mail.sqlite3`. Override it with `MOCHI_DB`. The gateway health check is at `/healthz`.

</details>

## Credits

Team LMAO Anything built the prototype during the hackathon using Kiro, Claude Code and Codex. It started from the Next.js `create-next-app` scaffold. The implementation uses React, TypeScript, Tailwind CSS, the Python MCP SDK and SQLite. The Claude Desktop bridge uses `mcp-proxy`. The mascot was made with ChatGPT. GitHub, Gmail and Google Drive logos belong to their respective owners.

[demo]: https://unconsumable-collotypic-qiana.ngrok-free.dev/dashboard/
[deck]: https://canva.link/qupu10jgirfb7n4
