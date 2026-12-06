"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, Mic, Square, Volume2, VolumeX } from "lucide-react";
import { COMPANION_NAME, Mascot, type Mood } from "@/components/companion";
import { btn, focusRing } from "@/components/ui";
import { CONNECTORS } from "@/lib/api";
import { request, type SetupMessage, type SetupRecommendation, type WorkspaceState } from "@/lib/workspace";


// lib.dom has the result types but not the recognizer itself, so declare the bit we use.
type Recognizer = {
  lang: string;
  interimResults: boolean;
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

const EXAMPLE = "Check the latest GitHub release and email a summary to the TAs.";
const START: SetupMessage = {
  role: "assistant",
  content: "What do you need your assistant to do? Tell me what it should read or change, and I’ll recommend the access it needs.",
};
const TOOL_LABELS = new Map(CONNECTORS.flatMap((connector) => connector.tools.map(
  (tool) => [tool.name, `${connector.name} · ${tool.summary}`],
)));

type Props = {
  workspace: WorkspaceState;
  busy: boolean;
  onApplied: () => Promise<void>;
};

export function MochiChat({ workspace, busy, onApplied }: Props) {
  const [messages, setMessages] = useState<SetupMessage[]>([]);
  const [proposal, setProposal] = useState<SetupRecommendation["proposal"]>();
  const [draft, setDraft] = useState("");
  const [operation, setOperation] = useState<"recommend" | "approve">();
  const [error, setError] = useState("");
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voice, setVoice] = useState(false);
  const [voiceError, setVoiceError] = useState("");
  const [Recognizer] = useState(getRecognizer);
  const voiceOn = useRef(false);
  const rec = useRef<Recognizer | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const requestInFlight = useRef(false);
  const working = !!operation || busy;
  const unavailable = !workspace.setup_model_ready;
  const fields = { workspace: workspace.workspace, csrf: workspace.csrf };

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [messages, proposal, operation]);

  useEffect(() => () => {
    if (rec.current) {
      rec.current.onend = null;
      rec.current.abort();
    }
    if ("speechSynthesis" in window) speechSynthesis.cancel();
  }, []);

  function setVoiceOn(on: boolean) {
    voiceOn.current = on;
    setVoice(on);
    if (!on && "speechSynthesis" in window) speechSynthesis.cancel();
  }

  function speak(text: string) {
    if (!voiceOn.current || !("speechSynthesis" in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replaceAll("@", " at "));
    const voices = speechSynthesis.getVoices();
    u.voice =
      voices.find((v) => /samantha|google us english|karen|tessa|moira/i.test(v.name)) ??
      voices.find((v) => v.lang.startsWith("en")) ??
      null;
    u.pitch = 1.5;
    u.rate = 1.05;
    u.onstart = () => setSpeaking(true);
    u.onend = u.onerror = () => setSpeaking(false);
    speechSynthesis.speak(u);
  }

  async function send(raw: string) {
    const content = raw.trim();
    if (!content || unavailable || working || requestInFlight.current) return;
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
        ...fields, messages: JSON.stringify(next),
      });
      setMessages([...next, { role: "assistant", content: result.message }]);
      setDraft("");
      setProposal(result.proposal);
      speak(result.message);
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
      const content = "Setup applied. The gateway now enforces this policy for the active project.";
      setMessages((current) => [...current.slice(0, -1), {
        role: "assistant", content: `${current.at(-1)?.content}\n\n${content}`,
      }]);
      speak(content);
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
  }

  function listen() {
    if (!Recognizer) return;
    if (listening) return rec.current?.stop();
    setVoiceError("");
    setVoiceOn(true);
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    const r = new Recognizer();
    r.lang = "en-US";
    r.interimResults = true;
    let heard = "";
    r.onresult = (e) => {
      heard = Array.from(e.results, (res) => res[0].transcript).join("");
      setDraft(heard);
    };
    r.onerror = (e) => setVoiceError(VOICE_ERRORS[e.error] ?? (e.error === "aborted" ? "" : "Voice input stopped. Try again, or type instead."));
    r.onend = () => {
      setListening(false);
      if (heard.trim()) void send(heard);
    };
    rec.current = r;
    r.start();
    setListening(true);
  }

  const mood: Mood = speaking ? "excited" : working ? "working" : "idle";
  const status = listening ? "Listening…" : speaking ? "Speaking…" : "Setup agent";

  return (
    <section
      aria-label={`Chat with ${COMPANION_NAME}`}
      className="flex h-[36rem] flex-col overflow-hidden rounded-xl border border-border bg-card lg:h-[calc(100dvh-3rem)]"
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
        <button
          type="button"
          onClick={() => setVoiceOn(!voice)}
          aria-pressed={voice}
          aria-label={voice ? `Mute ${COMPANION_NAME}'s voice` : `Let ${COMPANION_NAME} speak replies`}
          title={voice ? "Voice replies on" : "Voice replies off"}
          className={btn.ghost}
        >
          {voice ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />}
        </button>
      </header>

      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2 text-xs">
        <p className="text-muted-foreground">{workspace.name}</p>
        {messages.length > 0 && (
          <button type="button" onClick={startOver} disabled={working || listening}
            className="shrink-0 text-primary underline disabled:opacity-50">
            Start over
          </button>
        )}
      </div>

      <div ref={logRef} role="log" className="flex flex-1 flex-col gap-2 overflow-y-auto px-4 py-3">
        {[START, ...messages].map(({ role, content }, index) => (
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
            <h3 className="font-semibold">Review project access</h3>
            <p className="text-muted-foreground">Every assistant using this project will have only the tools listed here.</p>
            {proposal.tools.length > 0 ? (
              <ul className="grid list-disc gap-1 pl-4">
                {proposal.tools.map((tool) => <li key={tool}>{TOOL_LABELS.get(tool) ?? tool}</li>)}
              </ul>
            ) : <p>No MCP tools</p>}
            <p className="break-words">
              <strong>Email destinations</strong>{' '}
              {proposal.recipients.length > 0 ? proposal.recipients.join(", ") : "Email sending disabled"}
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btn.primary} disabled={working || listening} onClick={approve}>
                {operation === "approve" ? "Applying…" : "Approve and apply"}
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
          id="mochi-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          autoComplete="off"
          maxLength={2000}
          disabled={unavailable || working}
          placeholder={listening ? "Listening…" : "Describe your workflow…"}
          className={`h-10 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm placeholder:text-muted-foreground ${focusRing}`}
        />
        {Recognizer && !unavailable && (
          <button
            type="button"
            onClick={listen}
            disabled={working}
            aria-pressed={listening}
            aria-label={listening ? "Stop listening" : `Talk to ${COMPANION_NAME}`}
            className={`${listening ? `${btn.primary} motion-safe:animate-pulse` : btn.secondary} px-3`}
          >
            {listening ? <Square className="size-4" aria-hidden /> : <Mic className="size-4" aria-hidden />}
          </button>
        )}
        <button type="submit" disabled={!draft.trim() || working || listening || unavailable} aria-label="Send" className={`${btn.primary} px-3`}>
          <ArrowUp className="size-4" aria-hidden />
        </button>
      </form>
      {voiceError ? (
        <p role="alert" className="px-4 pb-3 text-xs text-danger">
          {voiceError}
        </p>
      ) : (
        Recognizer && (
          <p className="px-4 pb-3 text-xs text-muted-foreground">
            Voice uses your browser&apos;s speech recognition, which may send audio to its provider.
          </p>
        )
      )}
    </section>
  );
}
