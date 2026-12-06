"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, TriangleExclamationPoint } from "lucide-react";
import { Companion, COMPANION_NAME, type Mood } from "@/components/companion";
import { Brand, btn, Choice, CodeBlock, ConnectorIcon, CopyField, focusRing, LoadError, Skeleton, ToolList } from "@/components/ui";
import { getConnectors, suggestConnectors, WORKSPACE, type Audience, type ConnectorId } from "@/lib/api";
import { saveSetup, useLoad } from "@/lib/hooks";

type Step = "welcome" | "workflow" | "reading" | "tools" | "audience" | "connect" | "done";
const PROGRESS: Step[] = ["workflow", "tools", "audience", "connect"];
const MOOD: Partial<Record<Step, Mood>> = { welcome: "excited", reading: "working", tools: "excited", done: "excited" };

const EXAMPLES = [
  {
    label: "Friday's AWS lab release",
    text: "Check whether Friday's AWS lab is ready. Compare the latest GitHub changes and CI results with the Drive handout and the TA email thread. Send the TAs a readiness brief with anything they need to fix before class.",
  },
  {
    label: "Weekly marking round-up",
    text: "Every Friday, read the TA notes in Drive and email the TAs a summary of which assignments still need marking.",
  },
];

type Client = "kiro" | "codex" | "claude";
const CLIENTS: { id: Client; name: string }[] = [
  { id: "kiro", name: "Kiro Web" },
  { id: "codex", name: "Codex" },
  { id: "claude", name: "Claude Code" },
];

export default function Onboarding() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("welcome");
  const [workflow, setWorkflow] = useState("");
  const [picked, setPicked] = useState<ConnectorId[]>([]);
  const [audience, setAudience] = useState<Audience>("ta");
  const [client, setClient] = useState<Client>("kiro");
  const [error, setError] = useState("");
  const connectors = useLoad(getConnectors);
  const heading = useRef<HTMLHeadingElement>(null);

  // Move focus to each new step's heading so keyboard and screen-reader users land in the right place.
  useEffect(() => {
    if (step !== "welcome") heading.current?.focus();
  }, [step]);

  const suggested = suggestConnectors(workflow);
  const hasGmail = picked.includes("gmail");
  const go = (next: Step) => {
    setError("");
    setStep(next);
  };

  function submitWorkflow(e: React.FormEvent) {
    e.preventDefault();
    if (workflow.trim().length < 15) return setError("Tell me a bit more. One sentence is enough.");
    setPicked(Object.keys(suggested) as ConnectorId[]);
    go("reading");
    setTimeout(() => setStep("tools"), 1300);
  }

  function finish() {
    saveSetup({ onboarded: true, workflow, connectors: picked, audience: hasGmail ? audience : "anyone", published: null });
    go("done");
  }

  const progress = PROGRESS.indexOf(step);
  const mcpUrl = typeof window === "undefined" ? "/mcp" : `${window.location.origin}/mcp`;
  const n = picked.length;

  const say: Record<Step, React.ReactNode> = {
    welcome: (
      <>
        Hi, I&apos;m {COMPANION_NAME}. Tell me how you work and I&apos;ll connect your AI assistant to the tools it
        needs, with only the access you mean to give it.
      </>
    ),
    workflow: <>Describe one task the way you&apos;d brief a TA. I&apos;ll work out which tools it touches.</>,
    reading: <>Reading your workflow…</>,
    tools:
      Object.keys(suggested).length > 0 ? (
        <>That touches {Object.keys(suggested).length} of your tools, so I&apos;ve ticked them. Untick anything it doesn&apos;t need.</>
      ) : (
        <>I couldn&apos;t match that to a tool. Tick the ones your assistant should use.</>
      ),
    audience: (
      <>
        Your assistant can <strong>send email</strong> through Gmail. Reading stays as it is. This only limits who it can send
        to.
      </>
    ),
    connect: <>One URL covers all {n} tools. Add it to the assistant you already use.</>,
    done:
      hasGmail && audience === "ta" ? (
        <>You&apos;re set. Next I&apos;ll prove the TA-only rule blocks a class-wide send and still delivers to the TAs, before it goes live.</>
      ) : (
        <>You&apos;re set. The dashboard shows what your assistant can reach, and you can tighten it there.</>
      ),
  };

  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-2xl items-center justify-between px-4 py-4">
        <Brand />
        <Link href="/dashboard" className={btn.ghost}>
          Set up manually
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 pb-16 pt-4 md:pt-10">
        {progress >= 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium text-muted-foreground">
              Step {progress + 1} of {PROGRESS.length}
            </p>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
              <div
                className="h-full rounded-full bg-linear-to-r from-accent-foreground to-primary transition-[width] duration-300"
                style={{ width: `${((progress + 1) / PROGRESS.length) * 100}%` }}
              />
            </div>
          </div>
        )}

        <Companion mood={MOOD[step] ?? "idle"} layout={["welcome", "reading", "done"].includes(step) ? "stack" : "row"}>
          {say[step]}
        </Companion>

        {step === "welcome" && (
          <div className="flex flex-col items-center gap-3">
            <h1 className="sr-only">Set up ToolPrint</h1>
            <div className="flex flex-wrap justify-center gap-3">
              <button type="button" onClick={() => go("workflow")} className={btn.primary}>
                Get started <ArrowRight className="size-4" aria-hidden />
              </button>
              <Link href="/dashboard" className={btn.secondary}>
                Set up manually
              </Link>
            </div>
            <p className="text-xs text-muted-foreground">About two minutes. Uses the preconfigured lab workspace.</p>
          </div>
        )}

        {step === "workflow" && (
          <form onSubmit={submitWorkflow} noValidate className="flex flex-col gap-4">
            <StepHeading ref={heading}>What should your assistant help with?</StepHeading>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="workflow" className="text-sm font-medium">
                Your workflow
              </label>
              <textarea
                id="workflow"
                rows={5}
                value={workflow}
                onChange={(e) => setWorkflow(e.target.value)}
                aria-invalid={!!error}
                aria-describedby={error ? "workflow-error" : undefined}
                placeholder="e.g. Check the lab repo's CI, compare it with the handout, and email the TAs a summary."
                className={`rounded-lg border bg-card p-3 text-sm leading-6 placeholder:text-muted-foreground ${
                  error ? "border-danger" : "border-border"
                } ${focusRing}`}
              />
              {error && (
                <p id="workflow-error" className="text-sm text-danger">
                  {error}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">Try an example:</span>
              {EXAMPLES.map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  onClick={() => {
                    setWorkflow(ex.text);
                    setError("");
                  }}
                  className={`min-h-10 rounded-full border border-border bg-card px-3 text-xs hover:bg-muted ${focusRing}`}
                >
                  {ex.label}
                </button>
              ))}
            </div>
            <Nav onBack={() => go("welcome")} next="Continue" />
          </form>
        )}

        {step === "reading" && (
          <div className="flex flex-col gap-3" aria-hidden>
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
        )}

        {step === "tools" && (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (n === 0) return setError("Tick at least one tool.");
              go(hasGmail ? "audience" : "connect");
            }}
            className="flex flex-col gap-4"
          >
            <StepHeading ref={heading}>Which tools does it need?</StepHeading>
            <fieldset className="flex flex-col gap-3" aria-describedby={error ? "tools-error" : "tools-note"}>
              <legend className="sr-only">Tools</legend>
              {connectors.status === "loading" && [0, 1, 2].map((i) => <Skeleton key={i} className="h-28" />)}
              {connectors.status === "error" && <LoadError onRetry={connectors.retry} />}
              {connectors.status === "ready" &&
                connectors.data.map((c) => (
                  <label
                    key={c.id}
                    className="flex cursor-pointer gap-3 rounded-xl border border-border bg-card p-4 transition-colors has-checked:border-primary has-focus-visible:ring-2 has-focus-visible:ring-ring"
                  >
                    <input
                      type="checkbox"
                      checked={picked.includes(c.id)}
                      onChange={(e) => {
                        setError("");
                        setPicked(e.target.checked ? [...picked, c.id] : picked.filter((p) => p !== c.id));
                      }}
                      className="mt-2.5 size-4 shrink-0 accent-primary focus-visible:outline-none"
                    />
                    <ConnectorIcon id={c.id} />
                    <span className="flex min-w-0 flex-1 flex-col gap-2">
                      <span className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          <span className="block text-sm font-medium">{c.name}</span>
                          <span className="block text-xs text-muted-foreground">{c.data}</span>
                        </span>
                        {suggested[c.id] && (
                          <span className="rounded-full bg-accent px-2 py-0.5 text-xs text-accent-foreground">
                            You mentioned “{suggested[c.id]}”
                          </span>
                        )}
                      </span>
                      <ToolList tools={c.tools} />
                    </span>
                  </label>
                ))}
            </fieldset>
            {error ? (
              <p id="tools-error" className="text-sm text-danger">
                {error}
              </p>
            ) : (
              <p id="tools-note" className="text-xs text-muted-foreground">
                The lab workspace offers these three connectors, each with seeded test data.
              </p>
            )}
            <Nav onBack={() => go("workflow")} next="Continue" />
          </form>
        )}

        {step === "audience" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              go("connect");
            }}
            className="flex flex-col gap-4"
          >
            <StepHeading ref={heading}>Who can receive what it sends?</StepHeading>
            <fieldset className="flex flex-col gap-3">
              <legend className="sr-only">Allowed recipients</legend>
              <Choice
                name="audience"
                checked={audience === "ta"}
                onChange={() => setAudience("ta")}
                title="TA inbox only"
                badge="Recommended"
              >
                Only <code className="font-mono">{WORKSPACE.inboxes[0].address}</code> can receive the readiness brief.
              </Choice>
              <Choice name="audience" checked={audience === "anyone"} onChange={() => setAudience("anyone")} title="Anyone">
                No limit. A typo or a prompt injection could send the brief to the whole class.
              </Choice>
            </fieldset>
            <p className="text-xs text-muted-foreground">
              Nothing goes live yet. I&apos;ll test this rule on the dashboard before you publish it.
            </p>
            <Nav onBack={() => go("tools")} next="Continue" />
          </form>
        )}

        {step === "connect" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              finish();
            }}
            className="flex flex-col gap-5"
          >
            <StepHeading ref={heading}>Connect your assistant</StepHeading>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="workspace" className="text-xs font-medium text-muted-foreground">
                Workspace
              </label>
              <select
                id="workspace"
                defaultValue={WORKSPACE.id}
                className={`h-10 rounded-lg border border-border bg-card px-3 text-sm ${focusRing}`}
              >
                <option value={WORKSPACE.id}>{WORKSPACE.name} (preconfigured)</option>
              </select>
            </div>
            <CopyField label="MCP server URL" value={mcpUrl} />
            <CopyField label="Scoped credential" value={WORKSPACE.credential} secret />

            <fieldset className="flex flex-col gap-3">
              <legend className="mb-1.5 text-xs font-medium text-muted-foreground">Your assistant</legend>
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
                {CLIENTS.map((c) => (
                  <label
                    key={c.id}
                    className="flex min-h-10 cursor-pointer items-center justify-center rounded-md px-2 text-center text-sm text-muted-foreground has-checked:bg-card has-checked:font-medium has-checked:text-foreground has-checked:shadow-sm has-focus-visible:ring-2 has-focus-visible:ring-ring"
                  >
                    <input
                      type="radio"
                      name="client"
                      value={c.id}
                      checked={client === c.id}
                      onChange={() => setClient(c.id)}
                      className="sr-only"
                    />
                    {c.name}
                  </label>
                ))}
              </div>
              <ClientSteps client={client} url={mcpUrl} />
            </fieldset>

            <p className="flex gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
              <TriangleExclamationPoint className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
              <span>
                Turn off any direct GitHub, Drive or Gmail connectors in your assistant. ToolPrint can only enforce rules on
                calls that go through it.
              </span>
            </p>
            <Nav onBack={() => go(hasGmail ? "audience" : "tools")} next="Finish setup" />
          </form>
        )}

        {step === "done" && (
          <div className="flex justify-center">
            <h1 className="sr-only">Setup complete</h1>
            <button type="button" onClick={() => router.push("/dashboard")} className={btn.primary}>
              Open dashboard <ArrowRight className="size-4" aria-hidden />
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

function StepHeading({ ref, children }: { ref: React.Ref<HTMLHeadingElement>; children: React.ReactNode }) {
  return (
    <h1 ref={ref} tabIndex={-1} className="text-2xl font-semibold tracking-tight focus:outline-none">
      {children}
    </h1>
  );
}

function Nav({ onBack, next }: { onBack: () => void; next: string }) {
  return (
    <div className="flex items-center justify-between gap-3 pt-2">
      <button type="button" onClick={onBack} className={btn.ghost}>
        <ArrowLeft className="size-4" aria-hidden /> Back
      </button>
      <button type="submit" className={btn.primary}>
        {next} <ArrowRight className="size-4" aria-hidden />
      </button>
    </div>
  );
}

function ClientSteps({ client, url }: { client: Client; url: string }) {
  if (client === "kiro")
    return (
      <ol className="list-decimal space-y-1 pl-5 text-sm">
        <li>In Kiro Web, open the MCP settings.</li>
        <li>Add a remote MCP server and paste the URL above.</li>
        <li>Paste the scoped credential when it asks for authentication.</li>
      </ol>
    );
  if (client === "codex")
    return (
      <div className="flex flex-col gap-2 text-sm">
        <p>
          Add this to <code className="font-mono">~/.codex/config.toml</code>, then set{" "}
          <code className="font-mono">TOOLPRINT_TOKEN</code> to the credential.
        </p>
        <CodeBlock label="Codex config" code={`[mcp_servers.toolprint]\nurl = "${url}"\nbearer_token_env_var = "TOOLPRINT_TOKEN"`} />
      </div>
    );
  return (
    <div className="flex flex-col gap-2 text-sm">
      <p>
        With <code className="font-mono">TOOLPRINT_TOKEN</code> set to the credential, run:
      </p>
      <CodeBlock
        label="Claude Code command"
        code={`claude mcp add --transport http toolprint ${url} \\\n  --header "Authorization: Bearer $TOOLPRINT_TOKEN"`}
      />
    </div>
  );
}
