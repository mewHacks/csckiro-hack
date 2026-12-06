ToolPrint Hackathon Project Brief

ToolPrint helps people see what their AI assistant can do with connected tools, narrow access that goes beyond what they intended, and verify that their workflow still works. For the Sunway × Kiro hackathon, we’ll use GitHub, Drive, and Gmail to prepare an AWS lab release with the demo agent, then show how ToolPrint limits who can receive the readiness brief.

Problem

Connecting a tool answers “may this assistant use this app?” It doesn’t necessarily answer “where can it post, what can it share, or who can receive it?” A permission list alone doesn’t tell users whether they can tighten access without breaking the work they connected the tool for.

How it works

ToolPrint inventories tools exposed through its hosted MCP gateway. In a synthetic workspace, it tests the user’s intended boundary against the baseline, proposes a narrower rule, and reruns the same checks. The dashboard shows both the gateway decision and what actually happened. The user can publish the tested rule for subsequent calls.

User journey

Connect. Select the preconfigured lab workspace in ToolPrint and configure the demo agent with its remote MCP URL and scoped demo credential. The three connectors sit behind that one URL.

Check lab readiness. Ask the agent to prepare Friday’s lab release using all three sources. It checks the GitHub PR and CI, compares the code changes with the Drive handout and TA notes, and reads the latest Gmail discussion.

Check whether Friday’s AWS lab is ready. Compare the latest GitHub changes and CI results with the Drive handout and the TA email thread. Send the TAs a readiness brief with anything they need to fix before class.

CI is green, but the student handout still describes the old IAM setup, and a TA has already reported that students get stuck there. The agent should flag the stale instructions and recommend fixing the handout before release.

Expose the gap and choose a fix. The synthetic baseline delivers the same readiness brief to either inbox. The lecturer selects TA inbox only and reviews the exact approved recipient. GitHub, Drive, and Gmail reads stay available.

Verify and publish. Use a reset test inbox for the rerun. Send the same brief through the same gateway with the proposed rule. Keep the tool and message fixed and vary only the recipient.

Test send

Before the rule

After the rule

TA inbox

Delivered

Still delivered

Whole-class inbox

Delivered

Gateway denies the call. The inbox stays empty.

Show the gateway decision beside the fake inbox. Then publish the tested rule and have the agent send the intended brief through the live demo route.

Architecture and technical choices

Layer

Hackathon implementation

Web dashboard

Show the three connectors, let the lecturer choose the TA inbox, and display the proposed restriction and before-and-after evidence.

Hosted MCP gateway

Use one /mcp endpoint to route calls to three preconfigured connectors. Before forwarding a send, check every supplied to, cc, and bcc address against the approved recipient. AGT can provide the policy decision.

Test runner

Send the fixed pair of requests through the gateway under the baseline and proposed rules. Verify delivery against the fake mail service’s records, independently of the tool response. Mark an unattempted call as not tested.

Upstream connectors

Use read-only GitHub and Drive tools against seeded test data. Use a Gmail-compatible connector for the synthetic TA thread and fake inbox. Expose only the fresh-send action for outbound mail so the destinations are visible in the request.

The demo agent uses a credential scoped to the gateway. Each upstream connection uses separate authorization if needed. Any direct connector left enabled is outside ToolPrint’s enforcement.

Impact and scope

The demo passes when the agent identifies the stale IAM instructions using the three sources, the TA brief still lands, and the gateway records a denial for the class send with no corresponding delivery. The test proves a recipient restriction on the demo route, not that ToolPrint can classify everything the brief contains.

The first user is someone who can add a custom connector for themselves or their team. The product bet is that they can fix an overbroad permission and verify it without writing policy code. Compare that workflow against AgentWard, which already offers policy recommendations and tests.

Build one hosted app, three preconfigured connector surfaces, and one recipient rule. Use Claude Desktop for the graphical demo once signed in, with Codex as the verified fallback. No live mail delivery, live-account OAuth onboarding, arbitrary connector registration, or native desktop app in the hackathon build.
