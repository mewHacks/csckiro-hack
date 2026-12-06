import { WORKSPACE, type CheckRow } from "./api";

export type Phase = "baseline" | "ta_only";
type Check = {
  policy: Phase;
  recipient: string;
  status: string;
  decision: string | null;
  deliveries: number | null;
  reason: string | null;
  attempt_id: string | null;
};
export type Report = {
  run_id: string;
  subject: string;
  source_receipt: string;
  passed: boolean;
  checks: Check[];
  errors: { policy: string; error: string }[];
};
export type SetupPolicy = { tools: string[]; recipients: string[] };
export type SetupMessage = { role: "user" | "assistant"; content: string };
export type SetupRecommendation = {
  message: string;
  proposal?: SetupPolicy & { approval: string; preset_name?: string };
};
export type WorkspaceState = {
  csrf: string;
  workspace: string;
  name: string;
  projects: { workspace: string; name: string; policy: Phase; setup: SetupPolicy | null }[];
  policy: Phase;
  published_run: string | null;
  endpoint: string;
  tools: string[];
  setup: SetupPolicy | null;
  setup_model_ready: boolean;
  github_repository: string;
  briefs: { receipt_id: string; subject: string }[];
  report: Report | null;
  activity: {
    attempt_id: string;
    recipients: string[];
    decision: string;
    delivered: number;
    decided_at: string;
  }[];
};

export async function request<T>(url: string, fields?: Record<string, string>): Promise<T> {
  const response = await fetch(
    url,
    fields ? { method: "POST", body: new URLSearchParams(fields) } : { cache: "no-store" },
  );
  if (response.status === 401) throw new Error("Sign in required");
  if (!response.headers.get("content-type")?.includes("application/json"))
    throw new Error("The hosted gateway is unavailable.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "The gateway could not complete this request.");
  return data;
}

export function inboxUrl(recipient?: string, phase?: Phase, run?: string) {
  const params = new URLSearchParams();
  if (recipient) params.set("recipient", recipient);
  if (phase && run) {
    params.set("phase", phase);
    params.set("run", run);
  }
  return "/demo/gmail/" + (params.size ? "?" + params : "");
}

export function results(report: Report): CheckRow[] {
  return WORKSPACE.inboxes.map((inbox) => {
    function outcome(phase: Phase) {
      const check = report.checks.find((c) => c.policy === phase && c.recipient === inbox.address);
      if (!check?.decision || check.deliveries == null || check.status !== "Passed") return null;
      return { allowed: check.decision === "allow", delivered: check.deliveries === 1 };
    }
    return { inbox, before: outcome("baseline"), after: outcome("ta_only") };
  });
}
