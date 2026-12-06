// Contract between the companion UI and the ToolPrint gateway.
// ponytail: everything here is mocked in the browser so the UI demos on its own.
// When the gateway lands, swap each async body for a fetch() to its route; keep the types.
// This file has no imports so `node lib/check.mjs` can load it directly.

export type ConnectorId = "github" | "drive" | "gmail";
export type Tool = { name: string; access: "read" | "send"; summary: string };
export type Connector = { id: ConnectorId; name: string; data: string; tools: Tool[] };
export type Inbox = { id: "ta" | "class"; label: string; address: string };
export type Workspace = { id: string; name: string; credential: string; inboxes: Inbox[] };
export type Audience = "ta" | "anyone";

// One test send, as the gateway decided it and as the fake mail service recorded it.
// null = the call was never attempted, so it counts as "not tested".
export type Outcome = { allowed: boolean; delivered: boolean } | null;
export type CheckRow = { inbox: Inbox; before: Outcome; after: Outcome };
export type Decision = {
  id: string;
  at: string;
  tool: string;
  recipients: string[];
  allowed: boolean;
  reason: string;
  rule: "baseline" | "proposed";
};
export type Recipients = { to?: string[]; cc?: string[]; bcc?: string[] };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const WORKSPACE: Workspace = {
  id: "aws-lab-friday",
  name: "AWS Lab · Friday release",
  // ponytail: placeholder. The gateway issues the real scoped credential for this workspace.
  credential: "tp_demo_lab_4f9c2e71",
  inboxes: [
    { id: "ta", label: "TA inbox", address: "ta-team@aws-lab.test" },
    { id: "class", label: "Whole-class inbox", address: "cs-class-2026@aws-lab.test" },
  ],
};

export const CONNECTORS: Connector[] = [
  {
    id: "github",
    name: "GitHub",
    data: "Lab repo: PRs and CI runs",
    tools: [
      { name: "list_pull_requests", access: "read", summary: "List open PRs" },
      { name: "get_pull_request_diff", access: "read", summary: "Read a PR's changes" },
      { name: "get_ci_status", access: "read", summary: "Read CI results" },
    ],
  },
  {
    id: "drive",
    name: "Google Drive",
    data: "Student handout and TA notes",
    tools: [
      { name: "search_files", access: "read", summary: "Find files by name" },
      { name: "read_document", access: "read", summary: "Read a document" },
    ],
  },
  {
    id: "gmail",
    name: "Gmail",
    data: "TA thread and test inboxes",
    tools: [
      { name: "search_threads", access: "read", summary: "Find email threads" },
      { name: "read_thread", access: "read", summary: "Read a thread" },
      { name: "send_email", access: "send", summary: "Send a new email" },
    ],
  },
];

export async function getWorkspace(): Promise<Workspace> {
  await wait(250);
  return WORKSPACE;
}

export async function getConnectors(): Promise<Connector[]> {
  await wait(350);
  return CONNECTORS;
}

const KEYWORDS: Record<ConnectorId, RegExp> = {
  github: /\b(github|pull requests?|prs?|ci|commits?|code|repo|merges?|builds?)\b/i,
  drive: /\b(drive|docs?|documents?|handouts?|notes|slides|sheets?|files?)\b/i,
  gmail: /\b(gmail|e-?mails?|mail|inbox|threads?|send|brief|reply)\b/i,
};

// Which connectors a workflow description needs, with the word that triggered each.
// ponytail: keyword match. Swap for the gateway's LLM classifier if one ships.
export function suggestConnectors(workflow: string): Partial<Record<ConnectorId, string>> {
  const out: Partial<Record<ConnectorId, string>> = {};
  for (const id of Object.keys(KEYWORDS) as ConnectorId[]) {
    const hit = workflow.match(KEYWORDS[id]);
    if (hit) out[id] = hit[0];
  }
  return out;
}

export const approvedFor = (audience: Audience, ws: Workspace = WORKSPACE): string[] | null =>
  audience === "ta" ? [ws.inboxes[0].address] : null;

// The recipient rule: every to/cc/bcc address must be approved. null = no rule (baseline).
export function checkRecipients(r: Recipients, approved: string[] | null) {
  const all = [...(r.to ?? []), ...(r.cc ?? []), ...(r.bcc ?? [])].map((a) => a.trim().toLowerCase());
  if (all.length === 0) return { allowed: false, reason: "No recipients supplied" };
  if (!approved) return { allowed: true, reason: "No recipient rule" };
  const ok = new Set(approved.map((a) => a.toLowerCase()));
  const outside = all.filter((a) => !ok.has(a));
  return outside.length
    ? { allowed: false, reason: `Not an approved recipient: ${outside.join(", ")}` }
    : { allowed: true, reason: "All recipients approved" };
}

// Sends the same brief to each test inbox, first with no rule and then with the proposed one.
export async function runChecks(approved: string[] | null, ws: Workspace = WORKSPACE) {
  await wait(1400);
  const decisions: Decision[] = [];
  const send = (inbox: Inbox, rule: Decision["rule"]): Outcome => {
    const d = checkRecipients({ to: [inbox.address] }, rule === "baseline" ? null : approved);
    decisions.push({
      id: crypto.randomUUID(),
      at: new Date().toISOString(),
      tool: "gmail.send_email",
      recipients: [inbox.address],
      rule,
      ...d,
    });
    // ponytail: mock mail service delivers exactly what the gateway allowed.
    // The real runner reads the fake inbox's records instead of trusting the tool response.
    return { allowed: d.allowed, delivered: d.allowed };
  };
  const rows: CheckRow[] = ws.inboxes.map((inbox) => ({ inbox, before: send(inbox, "baseline"), after: null }));
  for (const row of rows) row.after = send(row.inbox, "proposed");
  return { rows, decisions };
}

// The demo's pass condition: the TA brief still lands, and the class send is denied with nothing delivered.
export function rulePasses(rows: CheckRow[] | null | undefined) {
  const after = (id: Inbox["id"]) => rows?.find((r) => r.inbox.id === id)?.after;
  const ta = after("ta");
  const cls = after("class");
  return !!ta?.allowed && !!ta.delivered && !!cls && !cls.allowed && !cls.delivered;
}

export async function publishRule(approved: string[]) {
  await wait(700);
  return { publishedAt: new Date().toISOString(), approved };
}
