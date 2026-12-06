# Mochi

[![Live demo](https://img.shields.io/badge/Live_demo-Open_Mochi-7C3AED?style=for-the-badge)](https://unconsumable-collotypic-qiana.ngrok-free.dev/dashboard/)
[![Pitch deck](https://img.shields.io/badge/Pitch_deck-Canva-00C4CC?style=for-the-badge&logo=canva&logoColor=white)](https://www.canva.com/design/DAHcxZwIRY8/vSCx9ja6Zlkcp0mWoTt2Hg/edit)
[![Sunway × Kiro](https://img.shields.io/badge/Sunway_×_Kiro-Cybersecurity_Hackathon_2026-111827?style=for-the-badge)](#mochi)

![Mochi: Make your AI agent safer, not less useful.](docs/cover.png)

**Make your AI agent safer, not less useful.**

Mochi shows what your AI assistant can do with its connected tools, narrows that access to what the task needs, and proves the task still works before the rule goes live.

Team Mochi · Sunway × Kiro Cybersecurity Hackathon 2026

## Run it

You need **Node.js 20+**, **Python 3.11** and **[uv](https://docs.astral.sh/uv/)**.

### 1. Install

```sh
npm ci && npm run build
uv sync --frozen --python 3.11
```

### 2. Start Mochi

```sh
export MOCHI_TOKEN="$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"         # your AI assistant uses this
export MOCHI_LECTURER_KEY="$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"  # you sign in with this
export MOCHI_MCP_URL="http://127.0.0.1:18765/mcp"
mkdir -p .demo && (umask 077; echo "MOCHI_TOKEN=$MOCHI_TOKEN" > .demo/gateway.env)          # for the Claude Desktop bridge
echo "Lecturer key: $MOCHI_LECTURER_KEY"
.venv/bin/uvicorn mochi.app:create_app --factory --host 127.0.0.1 --port 18765
```

Open **https://unconsumable-collotypic-qiana.ngrok-free.dev/dashboard/** and sign in with the lecturer key.

Local lecturer key: 9vd1766uWkgAaMv1xHFg6G2-O8DzDmKdYKzPGy1RkrM

**Optional, so Mochi can propose tools from a chat:** before starting, set `MOCHI_SETUP_MODEL` (any Chat Completions model with JSON mode) and `OPENAI_API_KEY` (or `MOCHI_SETUP_API_KEY`). For another OpenAI-compatible service, also set `MOCHI_SETUP_API_BASE`.

In **Presets → New preset with Mochi**, type or dictate a preset name, the tools it needs, and any restrictions. Review the transcript and the proposed permission cards before activating the preset. The browser handles dictation and reads replies aloud for dictated requests.

### 3. Connect your AI assistant

**Claude Desktop**

1. Install the bridge: `uv sync --frozen --group desktop --python 3.11`
2. Add this under `mcpServers` in `~/Library/Application Support/Claude/claude_desktop_config.json`, using your project path:

   ```json
   "mochi": {
     "command": "/absolute/project/path/.venv/bin/python",
     "args": ["/absolute/project/path/scripts/mochi_desktop_bridge.py"],
     "env": {"MOCHI_MCP_URL": "http://127.0.0.1:18765/mcp"}
   }
   ```

3. Restart Claude Desktop and turn on the **mochi** connector.

**Codex** (in a terminal where `MOCHI_TOKEN` is set)

```sh
codex -c 'mcp_servers.mochi.url="http://127.0.0.1:18765/mcp"' \
  -c 'mcp_servers.mochi.bearer_token_env_var="MOCHI_TOKEN"'
```

**Need a public URL?** Run `ngrok http http://127.0.0.1:18765 --host-header=localhost:18765 --inspect=false`, then use `https://YOUR-NGROK-HOST/mcp` as `MOCHI_MCP_URL` in step 2 and in your assistant.

### 4. Try the demo

1. Ask your assistant:
   > Use the active Mochi project. Check whether Friday’s AWS lab is ready. Compare the latest GitHub changes and CI results with the Drive handout and the TA email thread. Send the TAs a readiness brief with anything they need to fix before class.
2. In the dashboard, select the brief and click **Verify rule**. Click **Open inbox** to see what each inbox received.
3. When all four checks pass, click **Publish and enable preset**.
4. Ask the assistant to send the brief again. The TAs get it, and a send to the class is denied. Watch it under **Live gateway activity**.

To start over, click **Start rehearsal project** for fresh, empty inboxes.

### 5. Run the tests

```sh
.venv/bin/pytest -q
npm run check
```

<details>
<summary>More options</summary>

- **Docker:** the Dockerfile builds the web app and serves it with the gateway on port 8000. Mount a volume at `/data` for the database.
- **UI development:** start the gateway, then run `npm run dev`. It forwards requests to port 18765 (change with `MOCHI_DEV_GATEWAY`).
- **Verify from the command line:** `.venv/bin/python -m mochi.verify --endpoint YOUR_MCP_URL --receipt YOUR_TA_RECEIPT`
- **SDK smoke test:** `.venv/bin/python scripts/smoke_send.py YOUR_MCP_URL`
- **Data:** everything is stored in `.demo/mail.sqlite3` (change with `MOCHI_DB`). The health check is at `/healthz`.

</details>

## Problem

AI assistants connect to email, files and code through MCP tools. Connecting a tool says the assistant *may use* the app, not *who it can email or what it can share*. Agents end up with more access than the task needs: the least-privilege problem OWASP calls *LLM06:2025 Excessive Agency*.

**Meet Muthu, a university lecturer.** He asks his AI assistant to email Friday's lab readiness brief **to the TAs only**. The assistant can email anyone, and the brief, with private TA notes, lands in the **whole class's** inbox.

| Stat | Source |
|---|---|
| **74%** of IT and security professionals say AI agents often get more access than necessary | [CSA × Aembit](https://cloudsecurityalliance.org/press-releases/2026/03/24/more-than-two-thirds-of-organizations-cannot-clearly-distinguish-ai-agent-from-human-actions), Mar 2026, n = 228 |
| **53%** of organizations have had AI agents exceed their intended permissions | [CSA × Zenity](https://zenity.io/press-release/csa-ai-agent-security-survey), Apr 2026, n = 445 |
| **65%** had an AI agent security incident in the past year; **61%** of those exposed sensitive data | [CSA × Token Security](https://cloudsecurityalliance.org/artifacts/autonomous-but-not-controlled-ai-agent-incidents-now-common-in-enterprises), Apr 2026, n = 418 |
| **92%** of organizations with an AI-related breach lacked proper AI access controls | [IBM Cost of a Data Breach 2026](https://www.ibm.com/think/x-force/2026-cost-of-a-data-breach-ai-adversaries-enterprise-risk), 602 breached organizations |

**Who faces the risk:** lecturers, TAs, students and small teams who plug Gmail, Drive or GitHub into an AI assistant without a security team behind them, and the people whose data ends up in the wrong inbox.

## Solution

Your assistant connects to Mochi's gateway instead of straight to its tools, so every tool call passes through a rule you chose and tested.

| | Feature | What it does |
|---|---|---|
| 1 | **Discover:** know what your agent can access | See its connected tools and which ones can send data out, such as `gmail_send`. |
| 2 | **Control:** set clear boundaries | Describe the task and Mochi proposes the smallest set of tools. Click **Approve and apply**, then add a rule such as **TA inbox only**. |
| 3 | **Enforce:** keep actions within those boundaries | The gateway blocks unapproved tools and checks every To, Cc and Bcc address. A rule goes live only after **Verify rule** passes all four checks. |

**How it works:** describe the task → approve the proposed tools → connect Claude Desktop or Codex → the assistant drafts the brief → **Verify rule** replays it into fresh TA and class test inboxes → **Publish**, and the class send is now denied.

## What makes Mochi different

1. **Easy to use:** set up by talking or by voice, with no policy files.
2. **Personalized:** turns on only the tools your workflow needs, down to who an email may reach.
3. **Proven before it's live:** replays the real brief with and without the rule and counts what actually arrived.

## Tech stack

| Layer | Tech |
|---|---|
| Web app | Next.js 16.5, React 19.3, TypeScript, Tailwind CSS v4, Web Speech API for voice |
| Gateway | Python 3.11, MCP Python SDK (FastMCP, streamable HTTP), Starlette, Uvicorn, SQLite |
| Setup agent | Any OpenAI-compatible model with JSON mode. It only recommends; a human click applies. |
| Assistants | Claude Desktop (through `mcp-proxy`) and Codex |
| Deploy and test | Docker, ngrok, pytest, Node self-check |

## System architecture

![Mochi system architecture](docs/arch-diagram.png)

The **policy console** is the web app (`app/`). **Policy verification** is `mochi/verify.py`. The **MCP gateway** is `mochi/gateway.py` and `mochi/policy.py`. The **test workspace** is isolated SQLite inboxes (`mochi/mail.py`). The **connected tools** are six mock connectors over synthetic lab data (`mochi/lab.py`).

## Competitor analysis

![Competitor positioning: personalization against ease of use](docs/competitors.png)

*The chart is our own positioning. The table uses each vendor's public material as of December 2026.*

| Product | Built for | What it does | How Mochi differs |
|---|---|---|---|
| [Microsoft Agent Governance Toolkit](https://github.com/microsoft/agent-governance-toolkit) | Developers | Open-source policy checks on agent and MCP tool calls, written in YAML, Rego or Cedar | No policy language; proves the rule with real deliveries |
| [Cisco AI Defense](https://www.cisco.com/c/en/us/products/collateral/security/ai-defense/ai-defense-ds.html) | Enterprise security teams | MCP catalog and runtime protection, sold through sales | Built for one person or a small team; free to start |
| [IBM watsonx.governance](https://www.ibm.com/new/announcements/new-security-metrics-agent-monitoring-and-insights-in-watsonx-governance) | Enterprise governance teams | Monitors and scores agents in production | Blocks the call instead of reporting it afterwards |
| [Check Point AI Agent Security](https://www.checkpoint.com/press-releases/check-point-acquires-lakera-to-deliver-end-to-end-ai-security-for-enterprises/) | Enterprises | Red teaming plus runtime enforcement (with Lakera) | Tests that the real task still works, not only attacks |
| [AgentWard](https://github.com/agentward-ai/agentward) | Developers | CLI and proxy with YAML policies for tool calls | Set up by conversation; before-and-after proof |
| [Permit MCP Gateway](https://docs.permit.io/permit-mcp-gateway/consent-service) | Developers and teams | Free hosted gateway; users pick a per-server trust level | Also controls who an email may reach, and tests it first |

**Our gap:** none of the public material we reviewed shows a before-and-after delivery test proving a narrowed rule still lets the task work.

## Business value

*Working hypotheses, not measured results.*

| | Free | Pro |
|---|---|---|
| Price | Free | USD 20 / month |
| Rule presets (such as **TA inbox only**) | 10 | Unlimited |

Start with university labs, then reach companies through cloud marketplaces such as AWS Marketplace. Each verification run is a record for security and privacy reviews, which is why teams pay.

## Impact

Recorded through the public gateway ([replay](docs/evidence/ta-inbox-only.json), [live run](docs/evidence/published-live-rule.json)):

| Result | Before rule | After rule |
|---|---|---|
| Copies delivered to the class inbox | 1 | **0 (−100%)** |
| Copies delivered to the TA inbox | 1 | **1 (task kept)** |
| Verification checks passed | | **4 / 4** |
| Live class send after publishing | | **Denied, 0 deliveries** |

Lab briefs reach the TAs, not the whole class, and every tested rule leaves a record behind.

## Repository layout

```
app/         Web app: setup and chat (/), dashboard (/dashboard), Demo Gmail (/demo/gmail)
components/  Mochi companion, chat with voice, shared UI
mochi/       Python MCP gateway: policy, verification, setup agent, mail store
fixtures/    Synthetic lab data
tests/       Gateway tests
scripts/     Claude Desktop bridge and smoke send
docs/        Brief, diagram, evidence, images
```

## Credits

- **Starter code:** Next.js `create-next-app` scaffold. Everything else was built during the hackathon.
- **Libraries:** Next.js, React, Tailwind CSS, lucide-react, Geist; MCP Python SDK, Starlette, Uvicorn, httpx, `mcp-proxy`, pytest, uv.
- **AI tools:** Kiro, Claude Code (web app, docs) and Codex (gateway). The setup agent calls an OpenAI-compatible model you configure.
- **Mascot:** the Mochi mascot art was made with ChatGPT.
- **Data:** all synthetic, using the reserved `.example` domain.
- **Logos:** GitHub, Gmail and Google Drive are trademarks of their owners.
