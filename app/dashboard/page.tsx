"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, Mail, RefreshCw } from "lucide-react";
import { Brand, btn, Card, ConnectorIcon, ToolList } from "@/components/ui";
import { LecturerAccess } from "@/components/lecturer-access";
import { LabSetup } from "@/components/lab-setup";
import { MochiChat } from "@/components/mochi-chat";
import { CONNECTORS, WORKSPACE, type Audience } from "@/lib/api";
import { inboxUrl, request, results, type Report, type WorkspaceState } from "@/lib/workspace";

const ta = WORKSPACE.inboxes[0].address;

export default function Dashboard() {
  const [data, setData] = useState<WorkspaceState | null>(null);
  const [error, setError] = useState("");
  const [signIn, setSignIn] = useState(false);
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState("");
  const lock = useRef(false);
  const refresh = useCallback(
    () =>
      request<WorkspaceState>("/api/workspace")
        .then((state) => {
          setSignIn(false);
          setError("");
          setData(state);
          setSelected((prev) =>
            state.briefs.some((b) => b.receipt_id === prev)
              ? prev
              : (state.report?.source_receipt ?? state.briefs[0]?.receipt_id ?? ""),
          );
        })
        .catch((err: Error) => {
          setData(null);
          setSignIn((err as Error).message === "Sign in required");
          setError((err as Error).message);
        }),
    [],
  );
  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (signIn) return <LecturerAccess onLogin={refresh} />;
  if (!data)
    return (
      <main className="m-auto p-8">
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button className={btn.secondary} onClick={refresh}>
              Retry
            </button>
          </>
        ) : (
          "Opening Mochi…"
        )}
      </main>
    );

  const state = data;
  const report = state.report;
  const live = state.policy === "ta_only";
  const passed = !!report?.passed && report.source_receipt === selected;
  const published = !!report && report.run_id === state.published_run;
  const connectors = CONNECTORS.map((c) => ({
    ...c,
    tools: c.tools.filter((t) => state.tools.includes(t.name)),
  })).filter((c) => c.tools.length);
  const setup = { audience: "ta" as const, connectors: connectors.map((c) => c.id) };

  async function act<T>(action: string, fields: Record<string, string> = {}) {
    if (lock.current) return null;
    lock.current = true;
    setBusy(action);
    setError("");
    try {
      const result = await request<T>("/dashboard/" + action, {
        csrf: state.csrf,
        workspace: state.workspace,
        ...fields,
      });
      await refresh();
      return result;
    } catch (err) {
      setError((err as Error).message);
      return null;
    } finally {
      lock.current = false;
      setBusy("");
    }
  }
  async function run(audience: Audience) {
    if (!selected || audience !== "ta") {
      setError("Select a delivered TA brief to verify.");
      return null;
    }
    const result = await act<Report>("verify", { receipt: selected, recipient: ta });
    return result ? results(result) : null;
  }
  async function publish() {
    if (!report || !passed) return false;
    return !!(await act("publish", { run: report.run_id, receipt: selected, recipient: ta }));
  }
  const tip = !selected
    ? "Send the first readiness brief from Claude, then refresh the workspace."
    : live
      ? "The TA-only rule is live. Open Demo Gmail to inspect a delivery."
      : passed
        ? "Review both inboxes, then publish the tested rule."
        : "Select a delivered readiness brief to test both recipients.";

  return (
    <div>
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3">
          <Brand />
          <a href={inboxUrl()} className={btn.secondary}>
            <Mail size={16} />
            Demo Gmail
          </a>
        </div>
      </header>
      <main className="mx-auto grid max-w-6xl items-start gap-6 px-5 py-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid min-w-0 gap-5">
          <div>
            <h1 className="text-3xl font-semibold">Friday AWS lab</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Live policy · {live ? "TA inbox only" : "Both lab inboxes"}
            </p>
          </div>
          {error && (
            <p role="alert" className="rounded-lg bg-danger/10 p-3">
              {error}
            </p>
          )}
          <LabSetup endpoint={state.endpoint} hasBrief={!!state.briefs.length} refresh={refresh} />
          <Card>
            <h2 className="text-xl font-semibold">Test the TA-only rule</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Replay one delivered brief. Every To, CC and BCC address must be {ta} after the rule.
            </p>
            <label htmlFor="brief" className="mt-4 block text-sm font-medium">
              Readiness brief
            </label>
            <div className="mt-1 flex flex-wrap gap-2">
              <select
                id="brief"
                value={selected}
                onChange={(e) => setSelected(e.target.value)}
                disabled={!!busy}
                className="min-w-0 flex-1 rounded-lg border border-border bg-card px-2"
              >
                {!state.briefs.length && <option value="">Waiting for the first TA brief</option>}
                {state.briefs.map((b) => (
                  <option key={b.receipt_id} value={b.receipt_id}>
                    {b.subject} · {b.receipt_id.slice(0, 8)}
                  </option>
                ))}
              </select>
              <button className={btn.primary} disabled={!selected || !!busy} onClick={() => run("ta")}>
                {busy === "verify" ? "Verifying…" : "Verify rule"}
              </button>
            </div>
          </Card>
          <Card>
            <h2 className="text-xl font-semibold">Before and after</h2>
            {!report ? (
              <p className="mt-2 text-sm text-muted-foreground">
                Verify a brief to compare delivery to the two inboxes.
              </p>
            ) : (
              <>
                <p className="mt-2 text-sm">
                  {report.subject} · {report.passed ? "4 checks passed" : "Review results"}
                </p>
                <table className="my-4 w-full table-fixed text-left text-sm">
                  <thead>
                    <tr>
                      {["Inbox", "Before · Baseline", "After · TA only"].map((s) => (
                        <th key={s} className="pb-2">
                          {s}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {WORKSPACE.inboxes.map((i) => (
                      <tr key={i.id} className="border-t border-border">
                        <th>{i.label}</th>
                        {(["baseline", "ta_only"] as const).map((p) => {
                          const c = report.checks.find((c) => c.policy === p && c.recipient === i.address);
                          return (
                            <td key={p} className="py-3 pr-1 align-top">
                              <strong>
                                {c?.decision === "allow"
                                  ? "Allowed"
                                  : c?.decision === "deny"
                                    ? "Denied"
                                    : "No decision"}
                              </strong>
                              <span className="block">{c?.deliveries ?? "Unknown"} {c?.deliveries === 1 ? "delivery" : "deliveries"}</span>
                              {c?.status !== "Passed" && <span>{c?.status ?? "Not tested"}</span>}
                              <a
                                className="text-primary underline"
                                href={inboxUrl(i.address, p, report.run_id)}
                              >
                                Open inbox
                              </a>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {report.errors.map((e) => (
                  <p key={e.policy} role="alert">
                    {e.policy} · {e.error}
                  </p>
                ))}
                {report.source_receipt !== selected && (
                  <p className="mb-2 text-sm">
                    These results belong to another brief. Verify the selected brief to publish its rule.
                  </p>
                )}
                <button className={btn.primary} disabled={!passed || published || !!busy} onClick={publish}>
                  {published
                    ? "Published to gateway"
                    : busy === "publish"
                      ? "Publishing…"
                      : "Publish tested rule"}
                </button>
              </>
            )}
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">Live gateway activity</h2>
              <button className={btn.ghost} onClick={refresh} disabled={!!busy}>
                <RefreshCw size={16} />
                Refresh
              </button>
            </div>
            {state.activity.length === 0 && (
              <p className="text-sm text-muted-foreground">Live sends will appear here.</p>
            )}
            {state.activity.map((a) => (
              <details key={a.attempt_id} className="border-t border-border py-3 text-sm">
                <summary className="cursor-pointer">
                  {a.decision === "allow" ? "Allowed" : "Denied"} · {a.recipients.join(", ")} · {a.delivered}{" "}
                  {a.delivered === 1 ? "delivery" : "deliveries"}
                </summary>
                <p className="my-2 break-all">
                  Attempt {a.attempt_id} · {a.decided_at} UTC
                </p>
                {a.recipients
                  .filter((r) => WORKSPACE.inboxes.some((i) => i.address === r))
                  .map((r) => (
                    <a key={r} href={inboxUrl(r)} className="mr-3 text-primary underline">
                      Open {r}
                    </a>
                  ))}
              </details>
            ))}
          </Card>
        </div>
        <aside className="grid min-w-0 gap-4">
          <MochiChat
            key={state.workspace}
            setup={setup}
            connectors={connectors}
            tip={{ mood: busy ? "working" : "idle", text: tip }}
            busy={!!busy}
            passed={passed}
            live={live}
            run={run}
            publish={publish}
          />
          <Card>
            <h2 className="font-semibold">Connected tools</h2>
            {connectors.map((c) => (
              <details key={c.id} className="mt-3 text-sm">
                <summary className="cursor-pointer">
                  <span className="inline-flex items-center gap-2 align-middle">
                    <ConnectorIcon id={c.id} />
                    {c.name}
                  </span>
                </summary>
                <ToolList tools={c.tools} />
              </details>
            ))}
          </Card>
          <Card>
            <a href={inboxUrl()} className="inline-flex items-center gap-2 text-primary underline">
              Open demo mail service <ExternalLink size={14} />
            </a>
            <details className="my-4 text-sm">
              <summary className="cursor-pointer">Start a new rehearsal</summary>
              <p className="my-2">
                Open fresh live inboxes under baseline access. Earlier receipts stay archived.
              </p>
              <button className={btn.secondary} disabled={!!busy} onClick={() => act("reset")}>
                Start fresh workspace
              </button>
            </details>
            <button className={btn.ghost} disabled={!!busy} onClick={() => act("logout")}>
              Sign out
            </button>
          </Card>
        </aside>
      </main>
    </div>
  );
}
