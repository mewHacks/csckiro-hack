"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, Layers, Mail, Plus, RefreshCw, X } from "lucide-react";
import { Brand, btn, Card, ConnectorIcon, focusRing, ToolList } from "@/components/ui";
import { Mascot } from "@/components/companion";
import { LecturerAccess } from "@/components/lecturer-access";
import { LabSetup } from "@/components/lab-setup";
import { MochiChat, PresetAccessCards } from "@/components/mochi-chat";
import { CONNECTORS, WORKSPACE, type Audience } from "@/lib/api";
import { inboxUrl, request, results, type Report, type WorkspaceState } from "@/lib/workspace";

const ta = WORKSPACE.inboxes[0].address;

export default function Dashboard() {
  const [data, setData] = useState<WorkspaceState | null>(null);
  const [error, setError] = useState("");
  const [signIn, setSignIn] = useState(false);
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState("");
  const [tab, setTab] = useState<"overview" | "presets">("overview");
  const [chatOpen, setChatOpen] = useState(false);
  const [newPresetChat, setNewPresetChat] = useState(0);
  const launcher = useRef<HTMLButtonElement>(null);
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
  const sendRecipients = (state.setup?.recipients ?? WORKSPACE.inboxes.map((inbox) => inbox.address))
    .filter((address) => !live || address === ta);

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
    if (!live && state.published_run) return !!(await act("preset", { enabled: "on" }));
    if (live || !report || !passed) return false;
    return !!(await act("publish", { run: report.run_id, receipt: selected, recipient: ta }));
  }
  function closeChat() {
    setChatOpen(false);
    launcher.current?.focus();
  }
  return (
    <div>
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
          <Brand />
          <a href={inboxUrl()} className={`${btn.secondary} ml-auto`}>
            <Mail size={16} />
            Demo Gmail
          </a>
          <nav aria-label="Dashboard views" className="order-last flex w-full gap-1 sm:order-none sm:w-auto">
            {(["overview", "presets"] as const).map(view => (
              <button key={view} type="button" aria-current={tab === view ? "page" : undefined}
                className={tab === view ? `${btn.ghost} bg-accent text-accent-foreground` : btn.ghost}
                onClick={() => setTab(view)}>
                {view === "overview" ? "Overview" : "Presets"}
              </button>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full min-w-0 max-w-6xl px-4 pt-6 pb-24 sm:px-5 sm:pt-8">
        {error && <p role="alert" className="mb-4 rounded-lg bg-danger/10 p-3 wrap-anywhere">{error}</p>}
        <div hidden={tab !== "overview"}>
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5">
          <div>
            <p className="text-sm font-medium text-muted-foreground">Active preset</p>
            <h1 className="text-3xl font-semibold wrap-anywhere">{state.name}</h1>
            <p className="mt-1 text-sm text-muted-foreground wrap-anywhere">
              Email access · {sendRecipients.join(", ") || "Sending disabled"}
            </p>
            <button type="button" className="mt-3 text-sm font-medium text-primary underline"
              onClick={() => setTab("presets")}>Manage presets</button>
          </div>
          <LabSetup key={state.workspace} endpoint={state.endpoint} hasBrief={!!state.briefs.length} refresh={refresh} />
          <Card>
            <h2 className="text-xl font-semibold">Email policy</h2>
            <p className="mt-1 text-sm text-muted-foreground">These settings apply across tasks in {state.name}.</p>
            <div className="my-4 flex items-center justify-between gap-3 border-y border-border py-4">
              <div><h3 className="font-semibold">TA inbox only</h3>
                <p id="preset-effect" className="text-sm text-muted-foreground">
                  {state.setup
                    ? "On limits the approved email destinations to the TA inbox. Off uses the approved destinations."
                    : `On allows only ${ta}. Off allows both the TA and whole-class inboxes.`}
                </p>
              </div>
              <button role="switch" aria-label="TA inbox only" aria-checked={live} aria-describedby="preset-effect"
                className={live ? btn.primary : btn.secondary} disabled={!!busy || (!live && !state.published_run && !passed)}
                onClick={() => live ? act("preset", { enabled: "off" }) : publish()}>{live ? "On" : "Off"}</button>
            </div>
            {!state.published_run && <p className="mb-3 text-sm">Verify one example before first enabling this preset.</p>}
            <details open={!state.published_run}>
              <summary className="cursor-pointer font-medium">{state.published_run ? "Retest with another example (optional)" : "Verify this preset"}</summary>
              <p className="mt-1 text-sm text-muted-foreground">
                Test the rule with one example email. Once published, every email sent through this project must use {ta} for all To, CC and BCC addresses.
              </p>
              <label htmlFor="brief" className="mt-4 block text-sm font-medium">
                Example email for this test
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
            </details>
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
                <table className="my-4 w-full table-fixed text-left text-sm wrap-anywhere">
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
                {!state.published_run && report.source_receipt !== selected && (
                  <p className="mb-2 text-sm">
                    These results use another example. Verify the selected example before publishing.
                  </p>
                )}
                {!state.published_run && <button className={btn.primary} disabled={!passed || live || !!busy} onClick={publish}>
                  {busy === "publish"
                      ? "Publishing…"
                      : "Publish and enable preset"}
                </button>}
              </>
            )}
          </Card>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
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
              <details key={a.attempt_id} className="border-t border-border py-3 text-sm wrap-anywhere">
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
        <aside className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
          <Card>
            <h2 className="font-semibold">Mock MCP connectors</h2>
            {CONNECTORS.map((connector) => {
              const enabled = connector.tools.filter((tool) => state.tools.includes(tool.name));
              return (
                <details key={connector.id} className="mt-3 text-sm">
                  <summary className="cursor-pointer">
                    <span className="inline-flex items-center gap-2 align-middle">
                      <ConnectorIcon id={connector.id} />
                      {connector.name}
                      <span className="text-xs text-muted-foreground">
                        {enabled.length ? `${enabled.length}/${connector.tools.length} enabled` : "Off"}
                      </span>
                    </span>
                  </summary>
                  <p className="my-2 text-xs text-muted-foreground">{connector.data}</p>
                  {enabled.length > 0 && <ToolList tools={enabled} />}
                </details>
              );
            })}
          </Card>
          <Card>
            <a href={inboxUrl()} className="inline-flex items-center gap-2 text-primary underline">
              Open demo mail service <ExternalLink size={14} />
            </a>
            <details className="my-4 text-sm">
              <summary className="cursor-pointer">Start a new rehearsal</summary>
              <p className="my-2">
                Open fresh live inboxes under baseline access. You can return to this setup from Presets.
              </p>
              <button className={btn.secondary} disabled={!!busy} onClick={() => act("reset")}>
                Start rehearsal project
              </button>
            </details>
            <button className={btn.ghost} disabled={!!busy} onClick={() => act("logout")}>
              Sign out
            </button>
          </Card>
        </aside>
        </div>
        </div>
        {tab === "presets" && <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-3xl font-semibold">Presets</h1>
              <p className="mt-1 text-sm text-muted-foreground">Switching presets changes the permissions for every assistant using this connection.</p>
            </div>
            <button type="button" className={btn.primary} onClick={() => { setNewPresetChat(value => value + 1); setChatOpen(true); }}>
              <Plus className="size-4" aria-hidden /> New preset with Mochi
            </button>
          </div>
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] items-start gap-4 md:grid-cols-2">
            {state.projects.map(preset => {
              const active = preset.workspace === state.workspace;
              const mailboxes = WORKSPACE.inboxes.map(inbox => inbox.address);
              const recipients = (preset.setup?.recipients ?? mailboxes)
                .filter(address => preset.policy !== "ta_only" || address === ta);
              const tools = preset.setup?.tools ?? CONNECTORS.flatMap(connector => connector.tools.map(tool => tool.name));
              return <Card key={preset.workspace} className={`grid gap-4 ${active ? "border-primary/35" : ""}`}>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
                    <Layers className="size-5" aria-hidden />
                  </span>
                  <h2 className="min-w-0 flex-1 text-lg font-semibold wrap-anywhere">{preset.name}</h2>
                  {active ? <span className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-3 py-1 text-xs font-medium text-success">
                    <span className="size-1.5 rounded-full bg-current" aria-hidden /> Active
                  </span> :
                    <button type="button" className={btn.secondary} disabled={!!busy}
                      onClick={() => void act("use-project", { target: preset.workspace })}>Activate preset</button>}
                </div>
                <div className="grid min-w-0 gap-2.5 border-t border-border pt-4">
                  <h3 className="text-sm font-medium text-muted-foreground">MCP permissions</h3>
                  <PresetAccessCards setup={{ tools, recipients }} repository={state.github_repository} />
                </div>
              </Card>;
            })}
          </div>
          <Card>
            <details>
              <summary className="cursor-pointer text-sm font-medium">Create a demo preset manually</summary>
              <form className="mt-3 grid gap-2" onSubmit={async e => {
                e.preventDefault();
                const form = e.currentTarget;
                if (await act("create-project", { name: String(new FormData(form).get("name")) })) form.reset();
              }}>
                <label htmlFor="project-name" className="text-sm">Preset name</label>
                <div className="flex flex-wrap gap-2">
                  <input id="project-name" name="name" required maxLength={80}
                    className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-card px-3" />
                  <button className={btn.secondary} disabled={!!busy}>Create and activate</button>
                </div>
                <p className="text-sm text-muted-foreground">This starts with all demo connectors enabled and empty test inboxes.</p>
              </form>
            </details>
          </Card>
        </div>}
      </main>
      <div className="fixed right-4 bottom-4 z-40 sm:right-6 sm:bottom-6"
        onKeyDown={e => { if (e.key === "Escape" && chatOpen) closeChat(); }}>
        <div id="mochi-chat-panel" hidden={!chatOpen}
          className="absolute right-0 bottom-[calc(100%+0.75rem)] w-[min(24rem,calc(100vw_-_2rem))] sm:w-[min(24rem,calc(100vw_-_3rem))]">
          <MochiChat key={`${state.workspace}:${newPresetChat}`} workspace={state} busy={!!busy} open={chatOpen}
            creatingPreset={newPresetChat > 0} onApplied={async () => {
              if (newPresetChat > 0) {
                closeChat();
                setNewPresetChat(0);
              }
              await refresh();
            }} />
        </div>
        <button ref={launcher} type="button" aria-controls="mochi-chat-panel" aria-expanded={chatOpen}
          aria-label={chatOpen ? "Hide Mochi" : "Open Mochi"}
          onClick={() => chatOpen ? closeChat() : setChatOpen(true)}
          className={`grid size-14 place-items-center overflow-hidden rounded-full border border-border bg-card shadow-lg transition-colors hover:bg-accent ${focusRing}`}>
          {chatOpen ? <X className="size-5" aria-hidden /> : <Mascot mood="idle" className="size-11 object-contain" />}
        </button>
      </div>
    </div>
  );
}
