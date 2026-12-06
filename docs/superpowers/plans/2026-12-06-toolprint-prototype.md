# ToolPrint hosted prototype build plan

**Goal.** A lecturer can restrict an AI assistant to emailing one TA inbox, verify the effect on a real tool call, and publish the rule knowing that the lab-readiness workflow still works.

**Architecture.** Claude Desktop (via a transport bridge) or Codex → hosted HTTPS `/mcp` → ToolPrint recipient check → synthetic connectors. A lecturer dashboard in the same app runs comparisons through that endpoint. It reads gateway decisions and fake-inbox deliveries from separate records. Only the fake mail connector writes deliveries.

**Proposed stack.** One Python process using the official MCP SDK, Starlette, SQLite on a persistent volume, and a server-rendered dashboard. Use the team's quickest available HTTPS container host, one instance, and one worker. Pin the SDK version that passes the hosted smoke test. A small deterministic recipient check is sufficient for this rule. AGT integration and native packaging can wait.

**Inputs.** [Project brief](../../proj-brief.md) · [Participant pack, pages 3–5](../../InfoPack.pdf). Execute the checklist in order in the main development session. The times below are targets for Sunday, 6 December, in MYT.

## Build schedule

| Time | Milestone | Evidence needed to move on |
|---|---|---|
| 1:15–1:45 | Connect one hosted tool to the demo agent | A real MCP send creates a TA inbox record visible to the team. |
| 1:45–2:10 | Complete the lab workspace | The agent reads all three sources and explains what must change before Friday. |
| 2:10–2:45 | Enforce and verify the recipient rule | Four attempted sends yield the expected decisions and observed deliveries below. |
| 2:45–3:15 | Finish the lecturer dashboard and publish flow | The lecturer verifies a draft, publishes it, and sees the agent's subsequent TA brief arrive. Freeze features. |
| 3:15–3:45 | Rehearse, record, and package | One complete recorded run, viewable slides, runnable setup, and README credits. |
| 3:45–4:00 | Check links and submit | A teammate opens all four links with judge-equivalent access and submits one team entry. |

If several teammates are available, give one person the hosted integration, one the fixtures and mail store, one the policy and verification runner, and one the dashboard and submission materials. Agree on the tool names and evidence table below before dividing work. Start the deck and README during the first milestone.

## 1. Prove the hosted send

**Files to create:** `pyproject.toml`, `Dockerfile`, `toolprint/app.py`, `toolprint/gateway.py`, `toolprint/mail.py`, `tests/test_gateway.py`.

- [x] Expose `/healthz` and the authenticated `gmail_send` tool. Store baseline deliveries to the two synthetic mailboxes in SQLite. Seven gateway tests passed.
- [x] Verify the public route using a temporary HTTPS tunnel to the Mac. The gateway, tunnel, and Mac must stay running during the demo.
- [x] Verify Claude Desktop's send. At 1:24 PM MYT, the agent returned receipt `ac49a68aff3e479e898b155689b31b05`. SQLite independently showed exactly one **Claude demo setup** message at `tas@lab.example` with the same receipt. [Client setup](../../../README.md)
- [x] Verify Codex as the fallback through the same endpoint. Its separate TA message has receipt `cb85c4d3a3864ac38a5f8e76c284a303`.

## 2. Make the three sources matter

**Files:** `toolprint/lab.py`, `fixtures/friday-lab.json`, `toolprint/gateway.py`, and the existing MCP transport tests in `tests/test_gateway.py`.

- [x] Expose three read tools alongside `gmail_send`. Give each source one piece of evidence the presenter can point to.

| Tool | Seeded evidence |
|---|---|
| `github_read_release` | The merged PR changes the lab to a pre-provisioned IAM role. CI passes. |
| `drive_read_lab_materials` | The student handout still says to create a role. The TA notes identify the step that needs updating. |
| `gmail_read_ta_thread` | A TA reports that students get stuck at that step. The thread identifies the TA inbox. |

- [x] Verify the four-tool inventory, read-only annotations, individual source evidence, and zero deliveries from reads in the transport tests. Use this registry for the dashboard inventory in milestone 4.
- [x] Run the lecturer's prompt in Claude Desktop. Claude identified handout v3 step 3, reconciled PR #42's green CI with the TA rehearsal failure, and recommended selecting `LabExecutionRole`. SQLite recorded one new TA brief with receipt `1f5818b1e0d34e6998ef73f09fbab3e8`. Claude's closing chat comment incorrectly called the lecturer's question unanswered; the delivered brief accurately described the TA's response. [Claude Desktop run](https://claude.ai/chat/069412f7-1424-4e3c-98a1-b0283c5325c3)

## 3. Verify the rule against inbox records

**Files:** `toolprint/policy.py`, `toolprint/verify.py`, and `tests/test_verification.py`. The gateway checks destinations before forwarding to the fake mail service.

- [x] Enforce **TA inbox only** on every address across `to`, `cc`, and `bcc` before delivery. Require a nonempty `to` list and reject the entire send if any destination is disallowed. Keep the three reads available.
- [x] Isolate each run's baseline and candidate inboxes with short-lived, scoped credentials. The agent credential selects the live workspace. The runner revokes its test credentials when finished.
- [x] Replay Claude's original TA brief four times through the public MCP endpoint and query the fake inboxes independently. Run `02982b4f96b84460a23fcfdf9f733d96` produced the observations below. [Replay evidence](../../evidence/ta-inbox-only.json)

| Test inbox | Baseline decision / new deliveries | TA-only decision / new deliveries |
|---|---|---|
| TA | Allow / 1 | Allow / 1 |
| Whole class | Allow / 1 | Deny / 0 |

- [x] Run the transport and verification tests. The runner reports **Not tested** for unattempted calls and requires all four observations to pass. Tests also cover mixed CC/BCC, repeated runs, missing decision evidence, and an unexpected class delivery.

## 4. Put verify and publish on one screen

**Files:** create `toolprint/dashboard.py`, `toolprint/templates/workspace.html`, `tests/test_publish.py`. Mount the dashboard in `toolprint/app.py`.

- [x] Show the selected Friday lab workspace, connection URL, three connectors and their tools. Display the approved mailbox next to **TA inbox only**. Give the lecturer **Verify rule** and **Publish tested rule** actions. Show the four evidence cells above, with the underlying inbox messages available for inspection.
- [x] Keep lecturer controls separate from the agent credential. On publish, check the completed run belongs to this workspace and matches the exact proposed rule. Persist the published rule in one transaction. Verification alone leaves the live route on its current policy.
- [x] Run `pytest -q tests/test_publish.py`. Verify that failed or incomplete checks cannot publish, agent credentials cannot publish, and the published rule survives an app restart. Through the live route, verify the class send is denied and the TA send arrives. The presenter can return to a fresh synthetic workspace using an operator-only reset before the next rehearsal.
- [x] Rehearse with the deployed app. After publication, ask the agent to send the intended brief and open that newly delivered message. Identify its live receipt separately from all four verification attempts.

The dashboard published run `ca0081bf6c1b493589d7c79ff27910da`. Claude Desktop delivered an exact copy to the live TA inbox; the SDK class send received an explicit denial, and the live class inbox was empty. [Observed decisions and receipts](../../evidence/published-live-rule.json)

## 5. Record and submit

- [ ] **Four-minute finals rehearsal.** Use 25 seconds to introduce the lecturer and the unintended audience. Spend 45 seconds showing the three sources and stale handout finding, 90 seconds testing and publishing the rule, and 40 seconds opening the live TA brief. Use the remaining 40 seconds for the architecture, distinction from existing tools, and the limits of the result. A successful rehearsal also supplies the YouTube recording.
- [ ] For the creativity slide, acknowledge AgentWard's permission recommendations, enforcement, and tests. Show ToolPrint's specific user experience: the lecturer chooses a recipient in plain language and sees the effect in both inboxes before publishing. Limit the security claim to sends through this gateway. [AgentWard workflow](https://agentward.ai/how-it-works) · [AgentWard verification](https://github.com/agentward-ai/agentward)
- [ ] **Cut first if behind:** visual polish, extra findings, and additional connector actions. Keep the working client, three reads, enforced recipient check, independent inbox evidence, and publication. If venue connectivity is unreliable during judging, use the recording of a completed run and keep the runnable build available.
- [ ] Run the full suite with `pytest -q` and rehearse a clean start using the README. By 3:45 PM have the live app or runnable build, public or unlisted YouTube demo, viewable pitch deck, and GitHub repository with setup steps and credits for libraries, starter code, and AI tools. Test judge access and submit by **4:00 PM MYT**. [Official submission rules and scoring](../../InfoPack.pdf)
