"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, Check, ChevronDown, LockKeyhole, Mic, Square } from "lucide-react";
import { COMPANION_NAME, Mascot, type Mood } from "@/components/companion";
import { btn, ConnectorIcon, focusRing } from "@/components/ui";
import { CONNECTORS } from "@/lib/api";
import { request, type SetupMessage, type SetupPolicy, type SetupRecommendation, type WorkspaceState } from "@/lib/workspace";


// lib.dom has the result types but not the recognizer itself, so declare the bit we use.
type Recognizer = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: SpeechRecognitionResultList }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type RecognizerCtor = new () => Recognizer;

function getRecognizer(): RecognizerCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognizerCtor; webkitSpeechRecognition?: RecognizerCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const VOICE_ERRORS: Record<string, string> = {
  "not-allowed": "Microphone access is blocked. Allow it from the address bar, then try again.",
  "no-speech": "I didn't hear anything. Tap the mic and try again.",
  "audio-capture": "I can't find a microphone.",
  network: "Voice needs an internet connection in this browser. You can type instead.",
};

const EXAMPLE = "Create a preset called Lab release. Read GitHub and send Gmail only to tas@lab.example.";
const START: SetupMessage = {
  role: "assistant",
  content: "Tell me what you want your preset to do. For a new preset, give it a name and tell me which tools and permissions it needs.",
};

export function PresetAccessCards({ setup, repository }: { setup: SetupPolicy; repository: string }) {
  const connectors = CONNECTORS.filter(connector => connector.tools.some(tool => setup.tools.includes(tool.name)));
  return connectors.length ? (
    <div className="grid min-w-0 gap-2.5">
      {connectors.map(connector => {
        const allowed = connector.tools.filter(tool =>
          setup.tools.includes(tool.name) && (tool.access !== "send" || setup.recipients.length > 0));
        const canSend = allowed.some(tool => tool.access === "send");
        const blocked = connector.tools.filter(tool => !allowed.includes(tool)).map(tool => tool.summary);
        if (canSend) blocked.push("Send to other addresses");
        if (connector.id === "github") blocked.push("Access other repositories", "Write to GitHub");
        return <details key={connector.id} className="group min-w-0 rounded-xl border border-border bg-card open:border-primary/30">
          <summary className={`flex min-w-0 cursor-pointer list-none items-center gap-3 rounded-xl p-3 transition-colors hover:bg-muted/70 [&::-webkit-details-marker]:hidden ${focusRing}`}>
            <ConnectorIcon id={connector.id} />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{connector.name} MCP</span>
              <span className="block text-xs text-muted-foreground wrap-anywhere">
                {connector.id === "github" ? repository : canSend ? `${setup.recipients.length} approved recipient${setup.recipients.length === 1 ? "" : "s"}` : allowed.length ? "Read only" : "No actions allowed"}
              </span>
            </span>
            <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <div className="grid gap-3 border-t border-border p-3 text-sm">
            <div className="rounded-lg bg-success/8 px-3 py-2.5">
              <p className="flex items-center gap-2 font-semibold text-success"><Check className="size-4" aria-hidden /> Allowed</p>
              {allowed.length ? <ul className="mt-1 grid gap-1 pl-6">
                {allowed.map(tool => <li key={tool.name}>{tool.summary}</li>)}
                {canSend && <li className="text-muted-foreground wrap-anywhere">To, CC and BCC · {setup.recipients.join(", ")}</li>}
              </ul> : <p className="mt-1 pl-6 text-muted-foreground">None</p>}
            </div>
            <div className="rounded-lg bg-danger/8 px-3 py-2.5">
              <p className="flex items-center gap-2 font-semibold text-danger"><LockKeyhole className="size-4" aria-hidden /> Blocked</p>
              <ul className="mt-1 grid gap-1 pl-6">
                {blocked.length ? blocked.map(rule => <li key={rule}>{rule}</li>) :
                  <li>Actions outside the listed tools</li>}
              </ul>
            </div>
          </div>
        </details>;
      })}
    </div>
  ) : <p>No MCP tools enabled</p>;
}

type Props = {
  workspace: WorkspaceState;
  busy: boolean;
  open: boolean;
  creatingPreset: boolean;
  onApplied: () => Promise<void>;
};

export function MochiChat({ workspace, busy, open, creatingPreset, onApplied }: Props) {
  const [messages, setMessages] = useState<SetupMessage[]>([]);
  const [proposal, setProposal] = useState<SetupRecommendation["proposal"]>();
  const [draft, setDraft] = useState("");
  const [operation, setOperation] = useState<"recommend" | "approve">();
  const [error, setError] = useState("");
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [language, setLanguage] = useState("en-MY");
  const [voiceError, setVoiceError] = useState("");
  const rec = useRef<Recognizer | null>(null);
  const usedDictation = useRef(false);
  const isOpen = useRef(open);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const requestInFlight = useRef(false);
  const working = !!operation || busy;
  const unavailable = !workspace.setup_model_ready;
  const fields = { workspace: workspace.workspace, csrf: workspace.csrf };

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [messages, proposal, operation, open]);

  useEffect(() => {
    isOpen.current = open;
    if (open) inputRef.current?.focus();
    else {
      rec.current?.stop();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    }
  }, [open]);

  useEffect(() => () => {
    if (rec.current) {
      rec.current.onresult = null;
      rec.current.onerror = null;
      rec.current.onend = null;
      rec.current.abort();
    }
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }, []);

  function readReply(text: string) {
    if (!isOpen.current || !("speechSynthesis" in window) || !window.SpeechSynthesisUtterance) return;
    const reply = new SpeechSynthesisUtterance(text);
    reply.lang = language;
    reply.onend = reply.onerror = () => setSpeaking(false);
    try {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(reply);
      setSpeaking(true);
    } catch {
      setSpeaking(false);
    }
  }

  async function send(raw: string) {
    const content = raw.trim();
    if (!content || unavailable || working || listening || requestInFlight.current) return;
    if (messages.length >= 16) {
      setError("Start a fresh setup chat to continue.");
      return;
    }
    requestInFlight.current = true;
    setOperation("recommend");
    setError("");
    setProposal(undefined);
    const next: SetupMessage[] = [...messages, { role: "user", content }];
    try {
      const result = await request<SetupRecommendation>("/dashboard/setup-recommend", {
        ...fields, messages: JSON.stringify(next), ...(creatingPreset ? { intent: "new-preset" } : {}),
      });
      setMessages([...next, { role: "assistant", content: result.message }]);
      setDraft("");
      setProposal(result.proposal);
      if (usedDictation.current) readReply(result.message);
      usedDictation.current = false;
    } catch (err) {
      setError((err as Error).message);
      setDraft(content);
    } finally {
      setOperation(undefined);
      requestInFlight.current = false;
    }
  }

  async function approve() {
    if (!proposal || working || listening || requestInFlight.current) return;
    requestInFlight.current = true;
    setOperation("approve");
    setError("");
    try {
      await request("/dashboard/setup-approve", { ...fields, approval: proposal.approval });
      setProposal(undefined);
      await onApplied();
      const content = "Preset applied. The gateway now uses these permissions.";
      setMessages((current) => [...current.slice(0, -1), {
        role: "assistant", content: `${current.at(-1)?.content}\n\n${content}`,
      }]);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setOperation(undefined);
      requestInFlight.current = false;
    }
  }

  function startOver() {
    setMessages([]);
    setProposal(undefined);
    setDraft("");
    setError("");
    setVoiceError("");
    usedDictation.current = false;
  }

  function listen() {
    if (listening) return rec.current?.stop();
    const Recognizer = getRecognizer();
    if (!Recognizer) {
      setVoiceError("Voice input is unavailable in this browser. Type your request instead.");
      return;
    }
    setVoiceError("");
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeaking(false);
    const r = new Recognizer();
    r.lang = language;
    r.interimResults = true;
    r.continuous = true;
    const prefix = draft.trim();
    r.onresult = (e) => {
      const heard = Array.from(e.results, (res) => res[0].transcript).join("").trim();
      if (heard) usedDictation.current = true;
      setDraft([prefix, heard].filter(Boolean).join(" ").slice(0, 2000));
    };
    r.onerror = (e) => setVoiceError(VOICE_ERRORS[e.error] ?? (e.error === "aborted" ? "" : "Voice input stopped. Try again, or type instead."));
    r.onend = () => {
      rec.current = null;
      setListening(false);
    };
    rec.current = r;
    try {
      r.start();
      setListening(true);
    } catch {
      rec.current = null;
      setVoiceError("Could not start the microphone. Try again or type your request.");
    }
  }

  const mood: Mood = working || listening ? "working" : "idle";
  const status = listening ? "Listening…" : speaking && open ? "Reading reply…" : "Setup agent";

  return (
    <section
      aria-label={`Chat with ${COMPANION_NAME}`}
      className="flex h-[min(34rem,calc(100dvh_-_6rem))] min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xl"
    >
      <header className="flex items-center gap-3 border-b border-border px-4 py-3">
        <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent">
          <Mascot mood={mood} className="h-14 object-cover" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{COMPANION_NAME}</h2>
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {status}
          </p>
        </div>
      </header>

      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2 text-xs">
        <p className="text-muted-foreground">{creatingPreset ? "New preset" : workspace.name}</p>
        {messages.length > 0 && (
          <button type="button" onClick={startOver} disabled={working || listening}
            className="shrink-0 text-primary underline disabled:opacity-50">
            Reset chat
          </button>
        )}
      </div>

      <div ref={logRef} role="log" className="flex flex-1 flex-col gap-2 overflow-y-auto px-4 py-3">
        {[creatingPreset ? { ...START, content: "Name your new preset and describe the tools and permissions you need." } : START, ...messages].map(({ role, content }, index) => (
          <p key={index} className={`max-w-[95%] rounded-2xl px-3 py-2 text-sm leading-6 whitespace-pre-line break-words ${
            role === "user"
              ? "self-end rounded-br-sm bg-primary text-primary-foreground"
              : "self-start rounded-bl-sm border border-border bg-background"
          }`}>
            <span className="sr-only">{role === "user" ? "You: " : `${COMPANION_NAME}: `}</span>
            {content}
          </p>
        ))}
        {proposal && (
          <div className="grid gap-3 rounded-xl border border-border bg-muted p-3 text-sm">
            <h3 className="font-semibold">Preset draft · {proposal.preset_name ?? workspace.name}</h3>
            <PresetAccessCards setup={proposal} repository={workspace.github_repository} />
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btn.primary} disabled={working || listening} onClick={approve}>
                {operation === "approve" ? "Applying…" : proposal.preset_name ? "Save and activate preset" : "Approve and apply"}
              </button>
              <button type="button" className={btn.ghost} disabled={working || listening}
                onClick={() => { setProposal(undefined); setError(""); }}>
                Dismiss
              </button>
            </div>
          </div>
        )}
        {operation === "recommend" && <p className="text-sm text-muted-foreground">Reviewing your workflow…</p>}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        {unavailable && <p className="text-sm text-muted-foreground">Configure a setup model on the gateway to start a chat.</p>}
        {!messages.length && !unavailable && !working && (
          <button type="button" disabled={listening} onClick={() => void send(EXAMPLE)}
            className={`self-start rounded-lg border border-border px-3 py-2 text-left text-xs hover:bg-muted ${focusRing}`}>
            {EXAMPLE}
          </button>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(draft);
        }}
        className="flex items-center gap-2 border-t border-border p-3"
      >
        <label htmlFor="mochi-input" className="sr-only">
          Message {COMPANION_NAME}
        </label>
        <input
          ref={inputRef}
          id="mochi-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          autoComplete="off"
          maxLength={2000}
          disabled={working || listening}
          placeholder={listening ? "Listening…" : "Describe your workflow…"}
          className={`h-10 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm placeholder:text-muted-foreground ${focusRing}`}
        />
        <button
            type="button"
            onClick={listen}
            disabled={working}
            aria-pressed={listening}
            aria-label={listening ? "Stop dictation" : "Dictate a preset request"}
            title={listening ? "Stop dictation" : "Dictate a preset request"}
            className={`${listening ? `${btn.primary} motion-safe:animate-pulse` : btn.secondary} px-3`}
          >
            {listening ? <Square className="size-4" aria-hidden /> : <Mic className="size-4" aria-hidden />}
        </button>
        <button type="submit" disabled={!draft.trim() || working || listening || unavailable} aria-label="Send" className={`${btn.primary} px-3`}>
          <ArrowUp className="size-4" aria-hidden />
        </button>
      </form>
      <div className="flex items-center justify-between gap-2 px-4 pb-2 text-xs">
        <label className="flex items-center gap-2 text-muted-foreground">
          Voice language
          <select value={language} onChange={e => setLanguage(e.target.value)} disabled={listening || working}
            className={`rounded border border-border bg-background px-1.5 py-1 ${focusRing}`}>
            <option value="en-MY">English</option>
            <option value="zh-CN">中文</option>
            <option value="ms-MY">Bahasa Melayu</option>
          </select>
        </label>
        {speaking && <button type="button" className="font-medium text-primary underline"
          onClick={() => { window.speechSynthesis.cancel(); setSpeaking(false); }}>Stop reading</button>}
      </div>
      {voiceError ? (
        <p role="alert" className="px-4 pb-3 text-xs text-danger">
          {voiceError}
        </p>
      ) : (
        <p className="px-4 pb-3 text-xs text-muted-foreground">
          Review the transcript before sending. Your browser may send audio to its speech provider.
        </p>
      )}
    </section>
  );
}
