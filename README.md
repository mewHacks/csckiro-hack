# Mochi

![Mochi: Make your AI agent safer, not less useful.](docs/cover.png)

**Make your AI agent safer, not less useful.**

Your personal AI permission companion. Mochi shows what your AI assistant can do with its connected tools, narrows that access to what the task needs, and proves the task still works before the rule goes live.

Team Mochi · Sunway × Kiro Cybersecurity Hackathon 2026

### Where to find each judging criterion

| Criterion | Section |
|---|---|
| Working prototype (30%) | [How it works](#how-it-works), [Impact](#impact) (recorded evidence), [Run it](#run-it) |
| Cybersecurity relevance (25%) | [Problem](#problem), [Who faces the risk](#who-faces-the-risk) |
| Creativity (20%) | [What makes Mochi different](#what-makes-mochi-different), [Competitor analysis](#competitor-analysis) |
| Pitch and demo (25%) | [Meet Muthu](#meet-muthu), [How it works](#how-it-works) |

## Problem

AI assistants now connect to email, files and code through MCP (Model Context Protocol) tools. Connecting a tool answers "may this assistant use this app?" It doesn't answer "who can it email, what can it share, or where can it post?" Assistants get more access than the task needs, and nobody can tell whether tightening that access would break the work.

This is the **least-privilege** problem applied to AI agents. OWASP lists it as *LLM06:2025 Excessive Agency* in its Top 10 for LLM Applications.

### Meet Muthu

Muthu is a university lecturer. He asks his AI assistant to check whether Friday's AWS lab is ready and to email a readiness brief **to the TAs only**. The assistant has Gmail access that lets it email anyone. The brief, with private TA notes about what's broken in the lab, lands in the **whole class's** inbox. Nothing stopped it.

### The scale of it

| Stat | What it says | Source |
|---|---|---|
| **74%** | of IT and security professionals say AI agents often get more access than necessary | Cloud Security Alliance × Aembit, *Identity and Access Gaps in the Age of Autonomous AI*, Mar 2026, n = 228 ([link](https://cloudsecurityalliance.org/press-releases/2026/03/24/more-than-two-thirds-of-organizations-cannot-clearly-distinguish-ai-agent-from-human-actions)) |
| **53%** | of organizations have had AI agents exceed their intended permissions | Cloud Security Alliance × Zenity, Apr 2026, n = 445 ([link](https://zenity.io/press-release/csa-ai-agent-security-survey)) |
| **65%** | of organizations had at least one AI agent security incident in the past 12 months. **61%** of those incidents exposed sensitive data | Cloud Security Alliance × Token Security, *Autonomous but Not Controlled*, Apr 2026, n = 418 ([link](https://cloudsecurityalliance.org/artifacts/autonomous-but-not-controlled-ai-agent-incidents-now-common-in-enterprises)) |
| **92%** | of organizations with an AI-related breach lacked proper AI access controls. Only **40%** use access controls on AI models and data at all | IBM, *Cost of a Data Breach Report 2026*, 602 breached organizations ([link](https://www.ibm.com/think/x-force/2026-cost-of-a-data-breach-ai-adversaries-enterprise-risk)) |

### Who faces the risk

- **People who connect tools to an AI assistant:** lecturers, TAs, students and developers who plug Gmail, Drive or GitHub into Claude, Codex or another MCP client. Most have no security team behind them.
- **The people whose data leaks:** students and colleagues whose information ends up in the wrong inbox.
- **Small teams and institutions:** universities, labs and startups that use AI agents with shared data but can't afford enterprise AI-security platforms.

## Solution

Mochi is a companion web app plus an MCP gateway. Your assistant connects to Mochi's gateway instead of straight to its tools, so every tool call passes through a rule you chose and tested.

### Three key features

| | Feature | What it does |
|---|---|---|
| 1 | **Discover:** know what your agent can access | See its connected tools and which actions can share data. Mochi lists every tool behind the gateway and marks the ones that can send data out, such as `gmail_send`. |
| 2 | **Control:** set clear boundaries | Choose which tools the agent can use and who it can email. Tell Mochi the task and its setup agent proposes the smallest set of tools, preferring read-only ones. Nothing changes until you click **Approve and apply**. Add a rule such as **TA inbox only** to limit who receives email. |
| 3 | **Enforce:** keep actions within those boundaries | Route tool calls through Mochi's gateway to block disallowed actions. The gateway hides unapproved tools, rejects direct calls to them, and checks every address in To, Cc and Bcc, so hiding the class list in Bcc blocks the whole send. Before a rule goes live, **Verify rule** replays your real brief into isolated test inboxes, and **Publish** unlocks only after all four checks pass. |

You can also chat with Mochi, the companion, by text or voice. Mochi explains what your assistant can reach, and it runs checks and publishes once you confirm.

## How it works

Muthu's journey:

| Step | What happens |
|---|---|
| **1. Describe** | "Check the latest GitHub release and email a summary to the TAs." Mochi asks a follow-up if it needs to know where to read or who should receive mail. |
| **2. Approve** | Mochi proposes the tools (GitHub, Drive and Gmail reads, plus `gmail_send`) and the TA address. Muthu clicks **Approve and apply**. Slack, Calendar and Jira stay hidden from the assistant. |
| **3. Connect** | Muthu adds Mochi's MCP URL to Claude Desktop (through a small local bridge) or Codex. |
| **4. Work** | The assistant reads the release, handout and TA thread, then drafts the readiness brief. |
| **5. Verify** | On the dashboard, **Verify rule** sends the same brief to fresh TA and class test inboxes, under no rule and under **TA inbox only**. **Open inbox** shows each result in Demo Gmail. |
| **6. Publish** | After all four checks pass, **Publish and enable preset** turns the rule on for the live gateway. From then on, the brief reaches the TAs and a send to the class is denied. |

## What makes Mochi different

1. **Easy to use: set up by talking.** Describe your task, or say it out loud. You don't write a policy file or learn a policy language.
2. **Personalized: built around your workflow.** Mochi reads what you do and turns on only the tools that task needs, down to who an email may reach.
3. **Proven before it's live: tested, not just promised.** Mochi replays the real brief with and without the rule and counts what actually arrived. You publish only when the TA copy lands and the class copy is blocked.

Mochi is also a companion, not a console. The mascot reacts while it works and talks back when you use voice, so a lecturer with no security background can follow every step.

## Tech stack

| Layer | Tech |
|---|---|
| Web app | Next.js 16.5 (App Router, static export), React 19.3, TypeScript, Tailwind CSS v4, lucide-react, Geist font |
| Voice | Web Speech API (speech recognition and speech synthesis in the browser) |
| Gateway | Python 3.11, official MCP Python SDK (FastMCP over streamable HTTP), Starlette, Uvicorn |
| Policy and evidence | Recipient policy checks on To, Cc and Bcc; SQLite for decisions, deliveries and published rules |
| Setup agent | Any OpenAI-compatible Chat Completions model with JSON mode (`MOCHI_SETUP_MODEL`). It only recommends; the Approve button applies. |
| Assistants | Claude Desktop (through `mcp-proxy`) and Codex |
| Deployment | Docker (Node stage builds the web app, Python stage serves it with the gateway on one port); ngrok tunnel for the live demo |
| Tests | pytest (19 passing), plus a Node self-check for the frontend rule logic |

## System architecture

![Mochi system architecture](docs/arch-diagram.png)

| Box | In this repo |
|---|---|
| **Policy console** | The Mochi web app: setup chat, dashboard, Demo Gmail (`app/`, `components/`) |
| **Policy verification** | The replay runner (`mochi/verify.py`). It sends the real brief through the gateway and compares decisions with the inbox records. |
| **MCP gateway** | `mochi/gateway.py` and `mochi/policy.py`. They check the bearer token, scope the tool list, apply the recipient rule and log every decision. |
| **Test workspace** | Isolated SQLite inboxes created for each verification run (`mochi/mail.py`) |
| **Connected tools** | Six mock connectors over a synthetic lab (`mochi/lab.py`, `fixtures/friday-lab.json`): GitHub, Google Drive, Gmail, Slack, Google Calendar and Jira |

Assistants use a separate MCP credential (`MOCHI_TOKEN`). The browser uses a lecturer key (`MOCHI_LECTURER_KEY`). Neither appears in the page.

## Competitor analysis

![Competitor positioning: personalization against ease of use](docs/competitors.png)

*This chart shows our own positioning, a judgement rather than a measured score. The table below is based on each vendor's public material as of December 2026.*

| Product | Built for | What it does | How Mochi differs |
|---|---|---|---|
| [Microsoft Agent Governance Toolkit](https://github.com/microsoft/agent-governance-toolkit) | Developers building agents | Open source (MIT), public preview. Checks agent actions and MCP tool calls against policy before they run. Policies are written in YAML, OPA/Rego or Cedar. Its validator checks policy files for errors and conflicts. | No policy language. Mochi proves a rule against real deliveries before publishing it, not just that the policy file is valid. |
| [Cisco AI Defense](https://www.cisco.com/c/en/us/products/collateral/security/ai-defense/ai-defense-ds.html) | Enterprise security teams | Catalogs MCP servers. Runtime protection inspects MCP requests and blocks unauthorized tool use. Sold through Cisco sales. | Built for one lecturer or small team, set up in minutes, and free to start. |
| [IBM watsonx.governance](https://www.ibm.com/new/announcements/new-security-metrics-agent-monitoring-and-insights-in-watsonx-governance) | Enterprise AI governance and compliance teams | Monitors agents in production and scores them, for example on tool-selection quality. Paid and quote-based. | Mochi blocks the call at the gateway instead of reporting on it afterwards. |
| [Check Point AI Agent Security](https://www.checkpoint.com/press-releases/check-point-acquires-lakera-to-deliver-end-to-end-ai-security-for-enterprises/) (with Lakera) | Enterprises | AI red teaming before deployment and runtime enforcement for agents, prompts and MCP. Lakera was acquired in 2025. | Red teaming probes attacks. Mochi's test checks that the narrowed rule still lets the real task through. |
| [AgentWard](https://github.com/agentward-ai/agentward) | Developers | Source-available CLI. Scans MCP configs and routes tool calls through its proxy. YAML policies allow, block, ask for approval or redact. Flags risky tool combinations. | No YAML or CLI. Mochi sets up through conversation and proves the rule with a before-and-after test. |
| [Permit MCP Gateway](https://docs.permit.io/permit-mcp-gateway/consent-service) | Developers and teams | Hosted gateway with a free Community plan. On a consent screen, users pick a trust level (read, write, destructive) per MCP server, capped by an admin. | Permit decides which tools an agent may use. Mochi also decides who an email may reach, and tests that rule before it goes live. |

**Our gap:** none of the public material we reviewed describes a before-and-after delivery test that proves a narrowed rule still lets the task work. Enterprise tools are built for security teams; developer tools need policy files. Mochi is for the person who connected the tools.

## Business value

*These are working hypotheses, not measured results.*

| | Free | Pro |
|---|---|---|
| Price | Free | USD 20 / month |
| Rule presets (saved rules such as **TA inbox only**) | 10 | Unlimited |

- **Revenue:** the Pro subscription for heavy users, then team and institution licences with shared rules, single sign-on and audit export.
- **Go to market:** start with university labs, the scenario we demo, where lecturers already connect AI to student data. Then reach companies through cloud marketplaces such as AWS Marketplace.
- **Why people pay:** each verification run is a record showing that access was narrowed and the work still ran. That record is useful in security and privacy reviews.
- **Land and expand:** one lecturer's preset can become a department's shared rule.

## Impact

### Measured in our prototype

From a recorded replay through the public gateway endpoint ([evidence](docs/evidence/ta-inbox-only.json)) and the live run after publishing ([evidence](docs/evidence/published-live-rule.json)):

| Result | Before rule | After rule |
|---|---|---|
| Copies of the brief delivered to the class inbox | 1 | **0 (−100%)** |
| Copies delivered to the TA inbox | 1 | **1 (100% of the essential task kept)** |
| Verification checks passed | | **4 / 4** |
| Live send from Claude Desktop to the TAs | | **Allowed and delivered**, subject and body matching |
| Live send to the class after publishing | | **Denied, 0 deliveries** |

Hiding the class list in Cc or Bcc is blocked by the same To/Cc/Bcc check.

### Who benefits

- **People using AI assistants** get control without code: they see and limit what their assistant can send by asking Mochi.
- **Students and colleagues** keep private information where it belongs: lab briefs reach the TAs, not the whole class.
- **Institutions** get a record of each tested rule for privacy reviews, and they close the access-control gap that 92% of organizations with an AI-related breach had (IBM 2026).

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

Open **http://localhost:18765** and sign in with the lecturer key.

**Optional, so Mochi can propose tools from a chat:** before starting, set `MOCHI_SETUP_MODEL` (any Chat Completions model with JSON mode) and `OPENAI_API_KEY` (or `MOCHI_SETUP_API_KEY`). For another OpenAI-compatible service, also set `MOCHI_SETUP_API_BASE`.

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

## Repository layout

```
app/         Next.js routes: setup and chat (/), lecturer dashboard (/dashboard), Demo Gmail (/demo/gmail)
components/  Mochi companion, chat with voice, lab setup, shared UI
lib/         Gateway client types and frontend checks
mochi/       Python MCP gateway: policy, verification runner, setup agent, mail store, lecturer APIs
fixtures/    Synthetic Friday lab data
tests/       Gateway tests (pytest)
scripts/     Claude Desktop bridge and an SDK smoke send
docs/        Project brief, architecture diagram, recorded evidence, README images
```

## Credits

- **Starter code:** the web app began from the Next.js `create-next-app` scaffold. Everything else was built during the hackathon.
- **Libraries:** Next.js, React, Tailwind CSS, lucide-react and the Geist font; the official MCP Python SDK, Starlette, Uvicorn, httpx, `mcp-proxy`, pytest and uv.
- **AI tools:** Claude Code (web app, companion, docs) and Codex (gateway). At runtime, the setup agent calls an OpenAI-compatible model that you configure.
<!-- TODO: add Kiro here if the team used it. -->
- **Mascot:** <!-- TODO: credit the creator or tool used for the Mochi mascot art. -->
- **Data:** every lab record, inbox and email is synthetic, and uses the reserved `.example` domain.
- **Statistics:** Cloud Security Alliance with Aembit, Zenity and Token Security (2026), and IBM *Cost of a Data Breach Report 2026*, linked in [Problem](#problem).
- **Logos:** GitHub, Gmail and Google Drive logos in the images are trademarks of their owners and identify the mock connectors only.
