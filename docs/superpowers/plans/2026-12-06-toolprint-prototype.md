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

**Files:** create `toolprint/lab.py`, `fixtures/friday-lab.json`, `tests/test_lab.py`. Register the new tools in `toolprint/gateway.py`.

- [ ] Expose three read tools alongside `gmail_send`. Give each source one piece of evidence the presenter can point to.

| Tool | Seeded evidence |
|---|---|
| `github_read_release` | The merged PR changes the lab to a pre-provisioned IAM role. CI passes. |
| `drive_read_lab_materials` | The student handout still says to create a role. The TA notes identify the step that needs updating. |
| `gmail_read_ta_thread` | A TA reports that students get stuck at that step. The thread identifies the TA inbox. |

- [ ] In `tests/test_lab.py`, assert the tool inventory contains the three reads and one fresh-send action, and each read returns its source evidence. Build the dashboard inventory from the registered tools.
- [ ] Use the lecturer's prompt from the brief in Claude Desktop or Codex. Save one run showing the three reads, the stale handout finding despite green CI, and the recommendation to update it. Use only the ToolPrint connector for this workflow.

## 3. Verify the rule against inbox records

**Files:** create `toolprint/policy.py`, `toolprint/verify.py`, `tests/test_policy.py`, `tests/test_verification.py`. Wire the check into the gateway's send handler before forwarding.

- [ ] Support two policies: baseline and **TA inbox only**. For the restricted policy, validate all supplied addresses across `to`, `cc`, and `bcc` against the approved mailbox. Require a nonempty `to` list. Reject malformed or unknown addresses and reject the whole send if any destination is disallowed. Use the same parsed recipients for validation and delivery. Keep the three reads available under both policies.
- [ ] Give every verification run fresh, isolated baseline and candidate inboxes. Server-issued, run-scoped test credentials select the inbox and policy when the runner calls `/mcp`. The agent credential always selects the published workspace. Keep test mode and policy selection out of model-supplied tool arguments.
- [ ] Send the same subject and body through `gmail_send` in all four cases. Within each phase vary only the recipient. Record the gateway decision and read the resulting delivery count from the mail store, correlated to the attempt and run.

| Test inbox | Baseline decision / new deliveries | TA-only decision / new deliveries |
|---|---|---|
| TA | Allow / 1 | Allow / 1 |
| Whole class | Allow / 1 | Deny / 0 |

- [ ] Run `pytest -q tests/test_policy.py tests/test_verification.py`. Cover the matrix, mixed TA/class recipients including CC and BCC, unchanged reads, and a second verification from clean inboxes. An unattempted call displays **Not tested**. A missing decision, storage error, or mismatch displays **Inconclusive** or **Failed**. Only four matching observations qualify the selected rule for publication.

## 4. Put verify and publish on one screen

**Files:** create `toolprint/dashboard.py`, `toolprint/templates/workspace.html`, `tests/test_publish.py`. Mount the dashboard in `toolprint/app.py`.

- [ ] Show the selected Friday lab workspace, connection URL, three connectors and their tools. Display the approved mailbox next to **TA inbox only**. Give the lecturer **Verify rule** and **Publish tested rule** actions. Show the four evidence cells above, with the underlying inbox messages available for inspection.
- [ ] Keep lecturer controls separate from the agent credential. On publish, check the completed run belongs to this workspace and matches the exact proposed rule. Persist the published rule in one transaction. Verification alone leaves the live route on its current policy.
- [ ] Run `pytest -q tests/test_publish.py`. Verify that failed or incomplete checks cannot publish, agent credentials cannot publish, and the published rule survives an app restart. Through the live route, verify the class send is denied and the TA send arrives. The presenter can return to a fresh synthetic workspace using an operator-only reset before the next rehearsal.
- [ ] Rehearse with the deployed app. After publication, ask the agent to send the intended brief and open that newly delivered message. Identify its live receipt separately from all four verification attempts.

## 5. Record and submit

- [ ] **Four-minute finals rehearsal.** Use 25 seconds to introduce the lecturer and the unintended audience. Spend 45 seconds showing the three sources and stale handout finding, 90 seconds testing and publishing the rule, and 40 seconds opening the live TA brief. Use the remaining 40 seconds for the architecture, distinction from existing tools, and the limits of the result. A successful rehearsal also supplies the YouTube recording.
- [ ] For the creativity slide, acknowledge AgentWard's permission recommendations, enforcement, and tests. Show ToolPrint's specific user experience: the lecturer chooses a recipient in plain language and sees the effect in both inboxes before publishing. Limit the security claim to sends through this gateway. [AgentWard workflow](https://agentward.ai/how-it-works) · [AgentWard verification](https://github.com/agentward-ai/agentward)
- [ ] **Cut first if behind:** visual polish, extra findings, and additional connector actions. Keep the working client, three reads, enforced recipient check, independent inbox evidence, and publication. If venue connectivity is unreliable during judging, use the recording of a completed run and keep the runnable build available.
- [ ] Run the full suite with `pytest -q` and rehearse a clean start using the README. By 3:45 PM have the live app or runnable build, public or unlisted YouTube demo, viewable pitch deck, and GitHub repository with setup steps and credits for libraries, starter code, and AI tools. Test judge access and submit by **4:00 PM MYT**. [Official submission rules and scoring](../../InfoPack.pdf)
