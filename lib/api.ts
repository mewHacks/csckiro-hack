export type ConnectorId = "github" | "drive" | "gmail" | "slack" | "calendar" | "jira";
export type Tool = { name: string; access: "read" | "send"; summary: string };
export type Connector = { id: ConnectorId; name: string; data: string; tools: Tool[] };
export type Inbox = { id: "ta" | "class"; label: string; address: string };
export type Workspace = { id: string; name: string; inboxes: Inbox[] };
export type Audience = "ta" | "anyone";

// One test send, as the gateway decided it and as the fake mail service recorded it.
// null = the call was never attempted, so it counts as "not tested".
export type Outcome = { allowed: boolean; delivered: boolean } | null;
export type CheckRow = { inbox: Inbox; before: Outcome; after: Outcome };
export const WORKSPACE: Workspace = {
  id: "aws-lab-friday",
  name: "AWS Lab · Friday release",
  inboxes: [
    { id: "ta", label: "TA inbox", address: "tas@lab.example" },
    { id: "class", label: "Whole-class inbox", address: "class@lab.example" },
  ],
};

export const CONNECTORS: Connector[] = [
  {
    id: "github",
    name: "GitHub",
    data: "Lab repo: PRs and CI runs",
    tools: [
      { name: "github_read_release", access: "read", summary: "Read the release PR and CI" },
    ],
  },
  {
    id: "drive",
    name: "Google Drive",
    data: "Student handout and TA notes",
    tools: [
      { name: "drive_read_lab_materials", access: "read", summary: "Read the handout and TA notes" },
    ],
  },
  {
    id: "gmail",
    name: "Gmail",
    data: "TA thread and test inboxes",
    tools: [
      { name: "gmail_read_ta_thread", access: "read", summary: "Read the TA thread" },
      { name: "gmail_send", access: "send", summary: "Send a new email" },
    ],
  },
  {
    id: "slack",
    name: "Slack",
    data: "Friday lab coordination channel",
    tools: [{ name: "slack_read_lab_channel", access: "read", summary: "Read lab channel messages" }],
  },
  {
    id: "calendar",
    name: "Google Calendar",
    data: "Lab and rehearsal schedule",
    tools: [{ name: "calendar_read_lab_schedule", access: "read", summary: "Read the lab schedule" }],
  },
  {
    id: "jira",
    name: "Jira",
    data: "Friday lab issues and blockers",
    tools: [{ name: "jira_read_lab_issues", access: "read", summary: "Read lab issues" }],
  },
];

export function rulePasses(rows: CheckRow[] | null | undefined) {
  if (rows?.length !== 2) return false;
  return WORKSPACE.inboxes.every(inbox => {
    const row = rows.find(r => r.inbox.id === inbox.id);
    if (!row?.before?.allowed || !row.before.delivered || !row.after) return false;
    const expected = inbox.id === "ta";
    return row.after.allowed === expected && row.after.delivered === expected;
  });
}
