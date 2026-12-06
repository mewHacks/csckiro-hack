"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, Mic, Square, Volume2, VolumeX } from "lucide-react";
import { COMPANION_NAME, Mascot, type Mood } from "@/components/companion";
import { btn, focusRing } from "@/components/ui";
import { rulePasses, WORKSPACE, type Audience, type CheckRow, type Connector, type Outcome } from "@/lib/api";
import { saveSetup, type Setup } from "@/lib/hooks";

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

const TA = WORKSPACE.inboxes[0].address;
const START = ["What can my assistant do?", "Only let it email the TAs", "Verify the rule", "Publish the rule"];
const YES = /^(yes|yeah|yep|sure|ok(ay)?|do it|go ahead|confirm)\b/;
const NO = /^(no|nope|not (yet|now)|cancel|stop|never ?mind|keep it)\b/;

type Msg = { id: number; from: "mochi" | "me"; text: string };
type Props = {
  setup: Setup;
  connectors: Connector[];
  tip: { mood: Mood; text: React.ReactNode };
  busy: boolean;
  passed: boolean;
  live: boolean;
  run: (audience: Audience) => Promise<CheckRow[] | null>;
  publish: () => Promise<boolean>;
};

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const outcome = (o: Outcome) =>
  !o ? "not tested" : o.allowed && o.delivered ? "delivered" : !o.allowed && !o.delivered ? "blocked" : o.allowed ? "allowed but not delivered" : "blocked but delivered";

/** Chat with Mochi. It drives the real dashboard actions; voice uses the browser's own speech APIs. */
export function MochiChat({ setup, connectors, tip, busy, passed, live, run, publish }: Props) {
  const [msgs, setMsgs] = useState<Msg[]>([
    {
      id: 0,
      from: "mochi",
      text: `Hi, I'm ${COMPANION_NAME}! Ask me what your assistant can reach, or tell me to lock down who it can email. You can type or talk.`,
    },
  ]);
  const [chips, setChips] = useState(START);
  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [cheer, setCheer] = useState(false);
  const [voice, setVoice] = useState(false);
  const [voiceError, setVoiceError] = useState("");
  const [Recognizer] = useState(getRecognizer);
  const voiceOn = useRef(false);
  const pending = useRef<"publish" | "anyone" | null>(null);
  const nextId = useRef(1);
  const rec = useRef<Recognizer | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const gmailOn = setup.connectors.includes("gmail");

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [msgs, thinking]);

  useEffect(
    () => () => {
      rec.current?.abort();
      if ("speechSynthesis" in window) speechSynthesis.cancel();
    },
    [],
  );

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
    u.pitch = 1.5; // ponytail: a higher pitch is the whole "cute voice". Swap for a TTS service if it needs more character.
    u.rate = 1.05;
    u.onstart = () => setSpeaking(true);
    u.onend = u.onerror = () => setSpeaking(false);
    speechSynthesis.speak(u);
  }

  function add(from: Msg["from"], text: string) {
    setMsgs((m) => [...m, { id: nextId.current++, from, text }]);
  }

  function say(text: string, next: string[] = []) {
    add("mochi", text);
    setChips(next);
    speak(text);
  }

  function rule() {
    if (!gmailOn) return "It can't send email, because Gmail is off.";
    if (live) return `It can only email ${TA}, and that rule is live.`;
    if (setup.audience === "ta") return `You picked the TA inbox only, but it isn't published yet, so it can still email anyone.`;
    return "It can email anyone right now, including the whole class.";
  }

  function access() {
    const on = connectors.filter((c) => setup.connectors.includes(c.id));
    if (on.length === 0) return say("Right now it can't reach anything. All its tools are switched off.", START);
    const reach = list(on.map((c) => `${c.name} (${c.tools.length} tools)`));
    say(`Your assistant can reach ${reach}. Everything is read-only except sending email through Gmail. ${rule()}`, [
      setup.audience === "ta" ? "Verify the rule" : "Only let it email the TAs",
      "Is the rule live?",
    ]);
  }

  async function check(audience: Audience) {
    if (!gmailOn) return say("Gmail is off, so there's nothing to send or test.");
    if (busy) return say("The checks are already running. Give me a second.");
    say("Sending the same brief to both test inboxes, first with no rule, then with yours…");
    const rows = await run(audience);
    if (!rows) return say("The test run didn't finish, so nothing counts as tested. Want me to try again?", ["Verify the rule"]);
    const summary = rows
      .map((r) => `${r.inbox.label}: ${outcome(r.before)} before, ${outcome(r.after)} after.`)
      .join(" ");
    if (audience === "anyone")
      return say(`${summary} With no rule, the whole class gets it too. Want me to limit it to the TA inbox?`, ["Only let it email the TAs"]);
    if (!rulePasses(rows)) return say(`${summary} That doesn't match the rule, so I won't publish it.`, ["Verify the rule"]);
    pending.current = "publish";
    say(`${summary} The TA brief still lands and the class send is blocked. Should I publish the rule?`, ["Yes, publish it", "Not yet"]);
  }

  async function askPublish() {
    if (!gmailOn) return say("Gmail is off, so there's no rule to publish.");
    if (live && setup.audience === "ta") return say(`It's already live. Your assistant can only email ${TA}.`, ["What can my assistant do?"]);
    if (setup.audience === "anyone")
      return say("There's no rule to publish yet. Want me to limit it to the TA inbox first?", ["Only let it email the TAs"]);
    if (!passed) return check("ta");
    pending.current = "publish";
    say(`Publish the TA-only rule? After that, your assistant can only email ${TA}.`, ["Yes, publish it", "Not yet"]);
  }

  async function doPublish() {
    if (!(await publish())) return say("Publishing failed, so nothing changed. Want me to try again?", ["Publish the rule"]);
    setCheer(true);
    setTimeout(() => setCheer(false), 3000);
    say(`Done! The rule is live. Your assistant can only email ${TA} now.`, ["What can my assistant do?"]);
  }

  function restrict() {
    if (!gmailOn) return say("Gmail is off, so there's nothing to restrict.");
    if (setup.audience === "ta") return say("It's already set to the TA inbox only.", live ? [] : ["Verify the rule", "Publish the rule"]);
    saveSetup({ audience: "ta" });
    say(`Done. I've set the rule to ${TA} only. It isn't live until we publish it. Want me to test it first?`, ["Verify the rule"]);
  }

  function askAnyone() {
    if (setup.audience === "anyone") return say("It can already email anyone.", ["Only let it email the TAs"]);
    pending.current = "anyone";
    say("Are you sure? Then it could send the brief to the whole class.", ["Yes, let it email anyone", "No, keep it"]);
  }

  // ponytail: keyword intents, enough for the demo script. Swap respond() for the agent once it exists.
  async function respond(t: string) {
    const p = pending.current;
    pending.current = null;
    if (p && YES.test(t)) return p === "publish" ? doPublish() : (saveSetup({ audience: "anyone" }), say("Okay. It can email anyone now.", ["Only let it email the TAs"]));
    if (p && NO.test(t)) return say("Okay, I'll leave it as it is.", START);
    if (/^(hi|hello|hey)\b|\bhelp\b|what can you do/.test(t))
      return say("I can tell you what your assistant can reach, limit who it can email, run the before-and-after checks, and publish the rule.", START);
    const question = /^(can|could|is|are|does|do|what|which|who|how|will)\b/.test(t) || t.endsWith("?");
    if (question) {
      if (/\b(live|published|status)\b/.test(t)) return say(rule(), live ? [] : ["Publish the rule"]);
      if (/\b(class|students|everyone|anyone|email|send)\b/.test(t)) return say(rule(), live ? [] : ["Only let it email the TAs"]);
      if (/\b(do|access|reach|tools?|permissions?|connected)\b/.test(t)) return access();
    } else {
      if (/\b(publish|go live|make it live|enforce)\b/.test(t)) return askPublish();
      if (/\b(run|test|verify|prove)\b|\bchecks?\b/.test(t)) return check(setup.audience);
      if (/\b(anyone|everyone|no limit|unrestrict|open (it )?up)\b/.test(t)) return askAnyone();
      if (/\b(only|restrict|limit|lock|tighten)\b|\bta(s| inbox)?\b/.test(t)) return restrict();
    }
    say("I'm not sure how to help with that yet. Try one of these:", START);
  }

  async function send(raw: string) {
    const text = raw.trim();
    if (!text || thinking) return;
    add("me", text);
    setChips([]);
    setDraft("");
    setThinking(true);
    await wait(600);
    try {
      await respond(text.toLowerCase());
    } finally {
      setThinking(false);
    }
  }

  function listen() {
    if (!Recognizer) return;
    if (listening) return rec.current?.stop();
    setVoiceError("");
    setVoiceOn(true); // they spoke, so Mochi answers out loud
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
      if (heard.trim()) send(heard);
    };
    rec.current = r;
    r.start();
    setListening(true);
  }

  const mood: Mood = speaking || cheer ? "excited" : thinking || busy ? "working" : tip.mood;
  const status = listening ? "Listening…" : speaking ? "Speaking…" : thinking || busy ? "Thinking…" : "Your AI tools companion";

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

      <div className="border-b border-border bg-muted px-4 py-2 text-xs leading-5 text-muted-foreground">{tip.text}</div>

      <div ref={logRef} aria-live="polite" className="flex flex-1 flex-col gap-2 overflow-y-auto px-4 py-3">
        {msgs.map((m) => (
          <p
            key={m.id}
            className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-6 ${
              m.from === "me"
                ? "self-end rounded-br-sm bg-primary text-primary-foreground"
                : "self-start rounded-bl-sm border border-border bg-background"
            }`}
          >
            <span className="sr-only">{m.from === "me" ? "You: " : `${COMPANION_NAME}: `}</span>
            {m.text}
          </p>
        ))}
        {thinking && (
          <p className="self-start rounded-2xl rounded-bl-sm border border-border bg-background px-3 py-2 text-sm text-muted-foreground">
            <span className="motion-safe:animate-pulse">{COMPANION_NAME} is thinking…</span>
          </p>
        )}
      </div>

      {chips.length > 0 && !thinking && (
        <div className="flex flex-wrap gap-2 px-4 pb-2">
          {chips.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => send(c)}
              className={`min-h-9 rounded-full border border-border bg-background px-3 text-xs hover:bg-muted ${focusRing}`}
            >
              {c}
            </button>
          ))}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(draft);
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
          placeholder={listening ? "Listening…" : `Ask ${COMPANION_NAME}…`}
          className={`h-10 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm placeholder:text-muted-foreground ${focusRing}`}
        />
        {Recognizer && (
          <button
            type="button"
            onClick={listen}
            aria-pressed={listening}
            aria-label={listening ? "Stop listening" : `Talk to ${COMPANION_NAME}`}
            className={`${listening ? `${btn.primary} motion-safe:animate-pulse` : btn.secondary} px-3`}
          >
            {listening ? <Square className="size-4" aria-hidden /> : <Mic className="size-4" aria-hidden />}
          </button>
        )}
        <button type="submit" disabled={!draft.trim() || thinking} aria-label="Send" className={`${btn.primary} px-3`}>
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
