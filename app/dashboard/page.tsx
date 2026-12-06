"use client";

import Link from "next/link";
import { useState } from "react";
import { CircleCheck, CircleDashed, CircleX, Play, RotateCcw, Send, ShieldCheck, Upload } from "lucide-react";
import { type Mood } from "@/components/companion";
import { MochiChat } from "@/components/mochi-chat";
import { Brand, btn, Card, Choice, ConnectorIcon, CopyField, LoadError, Skeleton, ToolList } from "@/components/ui";
import {
  approvedFor,
  CONNECTORS,
  getConnectors,
  publishRule,
  rulePasses,
  runChecks,
  WORKSPACE,
  type Audience,
  type CheckRow,
  type ConnectorId,
  type Decision,
  type Outcome,
} from "@/lib/api";
import { saveSetup, useLoad, useSetup, type Setup } from "@/lib/hooks";

const time = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", second: "2-digit" });

export default function Dashboard() {
  const setup = useSetup();
  const connectors = useLoad(getConnectors);
  const [checks, setChecks] = useState<{ audience: Audience; rows: CheckRow[] } | null>(null);
  const [run, setRun] = useState<"idle" | "running" | "error">("idle");
  const [publish, setPublish] = useState<"idle" | "publishing" | "error">("idle");
  const [log, setLog] = useState<Decision[]>([]);

  if (!setup) return <DashboardSkeleton />;

  const gmailOn = setup.connectors.includes("gmail");
  const rows = checks?.audience === setup.audience ? checks.rows : null;
  const passed = setup.audience === "ta" && rulePasses(rows);
  const live = gmailOn && setup.published?.audience === "ta";

  // Shared by the buttons and by Mochi's chat, so both drive the same state.
  async function runAll(audience: Audience): Promise<CheckRow[] | null> {
    setRun("running");
    try {
      const res = await runChecks(approvedFor(audience));
      setChecks({ audience, rows: res.rows });
      setLog((l) => [...res.decisions.toReversed(), ...l].slice(0, 20));
      setRun("idle");
      return res.rows;
    } catch {
      setRun("error");
      return null;
    }
  }

  async function publishTa(): Promise<boolean> {
    setPublish("publishing");
    try {
      const res = await publishRule(approvedFor("ta")!);
      saveSetup({ published: { audience: "ta", at: res.publishedAt } });
      setPublish("idle");
      return true;
    } catch {
      setPublish("error");
      return false;
    }
  }

  function toggle(id: ConnectorId, on: boolean) {
    saveSetup({ connectors: on ? [...setup!.connectors, id] : setup!.connectors.filter((c) => c !== id) });
  }

  const mochi = mochiSays({ setup, gmailOn, live, running: run === "running", tested: !!rows, passed });

  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 md:px-6">
          <Brand />
          <Link href="/" className={btn.ghost}>
            Restart onboarding
          </Link>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-6 px-4 py-8 md:px-6 lg:grid-cols-[1fr_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <div className="flex flex-col gap-1">
            <p className="text-xs font-medium text-muted-foreground">Workspace</p>
            <h1 className="text-3xl font-semibold tracking-tight">{WORKSPACE.name}</h1>
            {setup.workflow && (
              <p className="mt-1 max-w-prose text-sm text-muted-foreground">
                <span className="font-medium text-foreground">Workflow:</span> {setup.workflow}
              </p>
            )}
          </div>

          <Card aria-labelledby="tools-h" className="flex flex-col gap-4">
            <div>
              <h2 id="tools-h" className="text-xl font-semibold">
                Connected tools
              </h2>
              <p className="text-sm text-muted-foreground">Your assistant reaches these through one MCP URL.</p>
            </div>
            {connectors.status === "loading" && [0, 1, 2].map((i) => <Skeleton key={i} className="h-16" />)}
            {connectors.status === "error" && <LoadError onRetry={connectors.retry} />}
            {connectors.status === "ready" && (
              <ul className="flex flex-col divide-y divide-border">
                {connectors.data.map((c) => {
                  const on = setup.connectors.includes(c.id);
                  return (
                    <li key={c.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
                      <div className="flex items-center gap-3">
                        <ConnectorIcon id={c.id} />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium">{c.name}</p>
                          <p className="truncate text-xs text-muted-foreground">{c.data}</p>
                        </div>
                        <Switch label={`${c.name} connected`} checked={on} onChange={(v) => toggle(c.id, v)} />
                      </div>
                      <details className="group pl-12">
                        <summary className="w-fit cursor-pointer rounded text-xs text-muted-foreground hover:text-foreground">
                          {c.tools.length} tools{c.tools.some((t) => t.access === "send") && ", including one that sends"}
                        </summary>
                        <div className="pt-2">
                          <ToolList tools={c.tools} />
                        </div>
                      </details>
                    </li>
                  );
                })}
              </ul>
            )}
            <details className="rounded-lg border border-border p-3">
              <summary className="cursor-pointer text-sm font-medium">Connection details</summary>
              <div className="flex flex-col gap-3 pt-3">
                <CopyField label="MCP server URL" value={`${window.location.origin}/mcp`} />
                <CopyField label="Scoped credential" value={WORKSPACE.credential} secret />
                <p className="text-xs text-muted-foreground">
                  This credential only works on the ToolPrint gateway. Each upstream tool keeps its own authorisation.
                </p>
              </div>
            </details>
          </Card>

          <Card aria-labelledby="rule-h" className="flex flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 id="rule-h" className="text-xl font-semibold">
                  Recipient rule
                </h2>
                <p className="text-sm text-muted-foreground">Who your assistant can email. Reading is unaffected.</p>
              </div>
              <RuleStatus setup={setup} gmailOn={gmailOn} live={live} />
            </div>

            {!gmailOn ? (
              <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
                Gmail is off, so your assistant can&apos;t send email. Turn it on above to set a rule.
              </p>
            ) : (
              <>
                <fieldset className="grid gap-3 md:grid-cols-2">
                  <legend className="sr-only">Allowed recipients</legend>
                  <Choice
                    name="audience"
                    checked={setup.audience === "ta"}
                    onChange={() => saveSetup({ audience: "ta" })}
                    title="TA inbox only"
                    badge="Recommended"
                  >
                    Only <code className="font-mono">{WORKSPACE.inboxes[0].address}</code>
                  </Choice>
                  <Choice name="audience" checked={setup.audience === "anyone"} onChange={() => saveSetup({ audience: "anyone" })} title="Anyone">
                    No restriction (today&apos;s baseline)
                  </Choice>
                </fieldset>

                {setup.audience === "ta" && (
                  <p className="rounded-lg border border-border bg-muted p-3 text-sm leading-6">
                    Allow <code className="font-mono">gmail.send_email</code> only when every <em>to</em>, <em>cc</em> and{" "}
                    <em>bcc</em> address is <code className="font-mono">{WORKSPACE.inboxes[0].address}</code>. Deny everything
                    else. GitHub, Drive and Gmail reads stay available.
                  </p>
                )}

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => runAll(setup.audience)}
                    disabled={run === "running"}
                    aria-busy={run === "running"}
                    className={passed ? btn.secondary : btn.primary}
                  >
                    <Play className="size-4" aria-hidden /> {rows ? "Rerun checks" : "Run checks"}
                  </button>
                  <button
                    type="button"
                    onClick={publishTa}
                    disabled={!passed || live || publish === "publishing"}
                    aria-busy={publish === "publishing"}
                    className={passed && !live ? btn.primary : btn.secondary}
                  >
                    <Upload className="size-4" aria-hidden />
                    {live ? "Published" : publish === "publishing" ? "Publishing…" : "Publish rule"}
                  </button>
                </div>
                {!passed && !live && (
                  <p className="text-xs text-muted-foreground">
                    {setup.audience === "anyone"
                      ? "Publishing needs a rule. Pick “TA inbox only” first."
                      : "Publishing unlocks once the checks below pass."}
                  </p>
                )}
                {publish === "error" && (
                  <p role="alert" className="text-sm text-danger">
                    Couldn&apos;t publish. The gateway didn&apos;t respond, so nothing changed. Try again.
                  </p>
                )}
              </>
            )}
          </Card>

          {gmailOn && (
            <Card aria-labelledby="checks-h" className="flex flex-col gap-4">
              <div>
                <h2 id="checks-h" className="text-xl font-semibold">
                  Before and after
                </h2>
                <p className="text-sm text-muted-foreground">
                  The same brief goes to each test inbox through the gateway. Delivery is read from the fake mail service, not
                  from the tool&apos;s reply.
                </p>
              </div>
              <ChecksTable
                rows={rows}
                stale={!!checks && !rows}
                state={run}
                audience={setup.audience}
                onRun={() => runAll(setup.audience)}
              />
              {rows && setup.audience === "ta" && (
                <p className={`flex items-center gap-2 text-sm font-medium ${passed ? "text-success" : "text-danger"}`}>
                  {passed ? <CircleCheck className="size-4" aria-hidden /> : <CircleX className="size-4" aria-hidden />}
                  {passed
                    ? "The TA brief still lands and the class send is denied."
                    : "The results don't match the rule. Don't publish yet."}
                </p>
              )}
            </Card>
          )}

          <Card aria-labelledby="log-h" className="flex flex-col gap-3">
            <h2 id="log-h" className="text-base font-medium">
              Gateway decisions
            </h2>
            {log.length === 0 ? (
              <p className="text-sm text-muted-foreground">No calls yet. Run checks to see each decision here.</p>
            ) : (
              <ol className="flex flex-col gap-3">
                {log.map((d) => (
                  <li key={d.id} className="flex gap-2 text-xs">
                    {d.allowed ? (
                      <Send className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                    ) : (
                      <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                    )}
                    <div className="min-w-0">
                      <p>
                        <span className={`font-semibold ${d.allowed ? "" : "text-primary"}`}>{d.allowed ? "Allowed" : "Denied"}</span>{" "}
                        <code className="font-mono">{d.tool}</code>
                      </p>
                      <p className="truncate font-mono text-muted-foreground">to {d.recipients.join(", ")}</p>
                      <p className="text-muted-foreground">
                        {d.rule === "baseline" ? "No rule" : "Proposed rule"} · <time dateTime={d.at}>{time.format(new Date(d.at))}</time>
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        <aside className="lg:sticky lg:top-6 lg:self-start">
          <MochiChat
            setup={setup}
            connectors={connectors.status === "ready" ? connectors.data : CONNECTORS}
            tip={{
              mood: mochi.mood,
              text: (
                <>
                  {mochi.text}
                  {!setup.onboarded && (
                    <>
                      {" "}
                      <Link href="/" className="font-medium text-primary underline underline-offset-2">
                        Walk me through setup.
                      </Link>
                    </>
                  )}
                </>
              ),
            }}
            busy={run === "running"}
            passed={passed}
            live={live}
            run={runAll}
            publish={publishTa}
          />
        </aside>
      </main>
    </div>
  );
}

function mochiSays(s: { setup: Setup; gmailOn: boolean; live: boolean; running: boolean; tested: boolean; passed: boolean }): {
  mood: Mood;
  text: React.ReactNode;
} {
  if (s.running) return { mood: "working", text: "Sending the same brief to both inboxes, with and without the rule…" };
  if (s.setup.connectors.length === 0)
    return { mood: "idle", text: "No tools are connected, so your assistant can't reach anything through ToolPrint." };
  if (!s.gmailOn) return { mood: "idle", text: "Gmail is off, so your assistant can only read. There's nothing to restrict." };
  if (s.live && s.setup.audience === "ta")
    return {
      mood: "excited",
      text: "The TA-only rule is live. Ask your assistant to send the readiness brief. It can only reach the TAs.",
    };
  if (s.setup.audience === "anyone")
    return s.live
      ? { mood: "idle", text: "The TA-only rule is still live. Choosing “Anyone” here doesn't change it." }
      : {
          mood: "idle",
          text: (
            <>
              Right now your assistant can email <strong>anyone</strong>, including the whole class. Pick “TA inbox only”
              and run checks.
            </>
          ),
        };
  if (!s.tested) return { mood: "idle", text: "Good choice. Run checks and I'll send the same brief to both inboxes, before and after the rule." };
  if (s.passed) return { mood: "excited", text: "The TA brief still lands and the class send is denied. Publish when you're ready." };
  return { mood: "idle", text: "Something doesn't match the rule. Check the table before you publish." };
}

function RuleStatus({ setup, gmailOn, live }: { setup: Setup; gmailOn: boolean; live: boolean }) {
  const [text, tone] = !gmailOn
    ? ["Not needed", "bg-muted text-muted-foreground"]
    : live
      ? [`Live: TA inbox only · ${time.format(new Date(setup.published!.at))}`, "bg-success/15 text-success"]
      : ["Not published", "bg-warning/15 text-warning"];
  return <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${tone}`}>{text}</span>;
}

function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="relative inline-flex cursor-pointer items-center py-2">
      <input
        type="checkbox"
        role="switch"
        aria-label={label}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span className="h-6 w-10 rounded-full bg-muted-foreground/40 transition-colors peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-card" />
      <span className="absolute left-0.5 size-5 rounded-full bg-card shadow-sm transition-transform peer-checked:translate-x-4" />
    </label>
  );
}

function ChecksTable({
  rows,
  stale,
  state,
  audience,
  onRun,
}: {
  rows: CheckRow[] | null;
  stale: boolean;
  state: "idle" | "running" | "error";
  audience: Audience;
  onRun: () => void;
}) {
  if (state === "running")
    return (
      <div className="flex flex-col gap-2" aria-busy>
        <Skeleton className="h-10" />
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
      </div>
    );
  if (state === "error")
    return (
      <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-danger/40 bg-danger/10 p-4 text-sm">
        The test run didn&apos;t finish, so nothing is marked as tested.
        <button type="button" onClick={onRun} className={btn.secondary}>
          <RotateCcw className="size-4" aria-hidden /> Retry
        </button>
      </div>
    );
  if (!rows)
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
        {stale ? "The rule changed since the last run. Run checks again to compare." : "Not tested yet. Run checks to compare both inboxes."}
        <button type="button" onClick={onRun} className={btn.secondary}>
          <Play className="size-4" aria-hidden /> Run checks
        </button>
      </div>
    );
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-md text-left text-sm">
        <caption className="sr-only">Test sends before and after the recipient rule</caption>
        <thead className="text-xs text-muted-foreground">
          <tr className="border-b border-border">
            <th scope="col" className="py-2 pr-4 font-medium">
              Test send
            </th>
            <th scope="col" className="py-2 pr-4 font-medium">
              Before the rule
            </th>
            <th scope="col" className="py-2 font-medium">
              After the rule
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const wanted = r.inbox.id === "ta" || audience === "anyone";
            return (
              <tr key={r.inbox.id} className="border-b border-border last:border-0">
                <th scope="row" className="py-3 pr-4 font-normal">
                  <span className="block font-medium">{r.inbox.label}</span>
                  <span className="block font-mono text-xs text-muted-foreground">{r.inbox.address}</span>
                </th>
                <td className="py-3 pr-4">
                  <OutcomeCell o={r.before} wanted={wanted} />
                </td>
                <td className="py-3">
                  <OutcomeCell o={r.after} wanted={wanted} after />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function OutcomeCell({ o, wanted, after = false }: { o: Outcome; wanted: boolean; after?: boolean }) {
  if (!o)
    return (
      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
        <CircleDashed className="size-4" aria-hidden /> Not tested
      </span>
    );
  const text =
    o.allowed && o.delivered
      ? after
        ? "Still delivered"
        : "Delivered"
      : !o.allowed && !o.delivered
        ? "Gateway denied · inbox empty"
        : o.allowed
          ? "Allowed · not delivered"
          : "Denied · but delivered";
  const good = o.delivered === wanted && o.allowed === o.delivered;
  const Icon = good ? CircleCheck : CircleX;
  return (
    <span className={`inline-flex items-center gap-1.5 ${good ? "text-success" : "text-danger"}`}>
      <Icon className="size-4 shrink-0" aria-hidden />
      {text}
      <span className="sr-only">{good ? "(as intended)" : "(not intended)"}</span>
    </span>
  );
}

function DashboardSkeleton() {
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-20 md:px-6 lg:grid-cols-[1fr_20rem]" aria-busy aria-label="Loading dashboard">
      <div className="flex flex-col gap-6">
        <Skeleton className="h-12 w-2/3" />
        <Skeleton className="h-64" />
        <Skeleton className="h-48" />
      </div>
      <Skeleton className="h-72" />
    </div>
  );
}
