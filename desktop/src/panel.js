// Mochi's chat panel. UI-only build: onboarding is real, agent replies are canned (see agentReply).
// `mochi` is the global from preload.js (contextBridge); redeclaring it is a SyntaxError.
const $ = (s) => document.querySelector(s);
const KEY = "mochi.setup";
const TA = "ta-team@aws-lab.test";

// ponytail: mirrors lib/api.ts; fetch from the ToolPrint gateway once it serves this
const CONNECTORS = [
  { id: "github", name: "GitHub", data: "Lab repo: PRs and CI runs", tools: ["list_pull_requests", "get_pull_request_diff", "get_ci_status"] },
  { id: "drive", name: "Google Drive", data: "Student handout and TA notes", tools: ["search_files", "read_document"] },
  { id: "gmail", name: "Gmail", data: "TA thread and test inboxes", tools: ["search_threads", "read_thread", "send_email"], sends: true },
];
const KEYWORDS = {
  github: /\b(github|pull requests?|prs?|ci|commits?|code|repo|merges?|builds?)\b/i,
  drive: /\b(drive|docs?|documents?|handouts?|notes|slides|sheets?|files?)\b/i,
  gmail: /\b(gmail|e-?mails?|mail|inbox|threads?|send|brief|reply)\b/i,
};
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
const DEFAULT = { onboarded: false, workflow: "", connectors: [], audience: "ta" };

let setup = load();
let stage = setup.onboarded ? "chat" : "workflow"; // workflow -> tools -> audience -> chat
let busy = false;
const log = $("#log");
const input = $("#input");
const send = $("#send");

function load() {
  try {
    return { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return { ...DEFAULT };
  }
}
function save(patch) {
  setup = { ...setup, ...patch };
  localStorage.setItem(KEY, JSON.stringify(setup));
  renderStatus();
}
const has = (id) => setup.connectors.includes(id);
const names = (ids) => {
  const n = CONNECTORS.filter((c) => ids.includes(c.id)).map((c) => c.name);
  return n.length < 2 ? n.join("") : `${n.slice(0, -1).join(", ")} and ${n.at(-1)}`;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// h("p", { class: "x", onclick }, "text", child): strings become text nodes, so user text can never inject HTML.
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, "");
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  el.append(...kids.flat().filter((k) => k != null && k !== false));
  return el;
}

const scroll = () => log.scrollTo({ top: log.scrollHeight, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
function say(...kids) {
  const m = h("div", { class: "msg mochi" }, ...kids.map((k) => (typeof k === "string" ? h("p", {}, k) : k)));
  log.append(m);
  scroll();
  return m;
}
function me(text) {
  log.append(h("div", { class: "msg me" }, text));
  scroll();
}
async function think(ms = 900) {
  mochi.mood("working");
  const dots = h("div", { class: "msg mochi typing", role: "status", "aria-label": "Mochi is typing" }, h("span"), h("span"), h("span"));
  log.append(dots);
  scroll();
  await wait(ms);
  dots.remove();
  mochi.mood("idle");
}
function cheer() {
  mochi.mood("excited");
  setTimeout(() => mochi.mood("idle"), 2500);
}

function setComposer() {
  const pending = stage === "tools" || stage === "audience";
  input.disabled = send.disabled = busy || pending;
  input.placeholder = busy ? "Mochi is thinking…" : pending ? "Choose an option above" : stage === "workflow" ? "Describe a task…" : "Ask Mochi…";
}
function renderStatus() {
  const n = setup.connectors.length;
  $("#status").textContent = setup.onboarded ? `${n} tool${n === 1 ? "" : "s"} via ToolPrint` : "Getting to know you";
}

// A group of quick replies. Locks after one pick so the conversation can't fork.
function chips(options, onPick) {
  const group = h("div", { class: "chips" });
  for (const [label, value] of options) {
    group.append(
      h("button", {
        type: "button",
        class: "chip",
        onclick: (e) => {
          for (const b of group.querySelectorAll("button")) b.disabled = true;
          e.currentTarget.classList.add("chosen");
          onPick(value, label);
        },
      }, label),
    );
  }
  return group;
}
const dashboardButton = () => h("button", { type: "button", class: "btn", onclick: () => mochi.openDashboard() }, "Open web dashboard");

async function run(fn) {
  busy = true;
  setComposer();
  try {
    await fn();
  } finally {
    busy = false;
    setComposer();
  }
}

async function onUser(text) {
  text = text.trim();
  if (!text || busy) return;
  me(text);
  await run(() => (stage === "workflow" ? onWorkflow(text) : agentReply(text)));
}

// --- Onboarding ---------------------------------------------------------

async function hello() {
  if (setup.onboarded) {
    say(`Hi again! I'm connected to ${names(setup.connectors) || "no tools yet"}. What are we working on?`);
    return;
  }
  mochi.show();
  await run(async () => {
    await think(500);
    say("Hi, I'm Mochi! I live on your desktop and help you get work done with your tools.");
    await think(700);
    say("To start, what does a typical day look like? Tell me one task you'd hand to an assistant.", chips(EXAMPLES.map((e) => [e.label, e.text]), (text) => onUser(text)));
  });
}

async function onWorkflow(text) {
  save({ workflow: text });
  await think(1100);
  const hits = {};
  for (const [id, re] of Object.entries(KEYWORDS)) {
    const m = text.match(re);
    if (m) hits[id] = m[0];
  }
  const picked = new Set(Object.keys(hits));
  const error = h("p", { class: "error", role: "alert" });
  const list = h(
    "div",
    { class: "tools" },
    CONNECTORS.map((c) =>
      h(
        "label",
        { class: "tool" },
        h("input", { type: "checkbox", checked: picked.has(c.id), onchange: (e) => (e.target.checked ? picked.add(c.id) : picked.delete(c.id)) }),
        h(
          "span",
          {},
          h("span", { class: "name" }, c.name),
          h("span", { class: "data" }, c.data),
          hits[c.id] && h("span", { class: "badge" }, `You mentioned “${hits[c.id]}”`),
          c.sends && h("span", { class: "badge send" }, "Can send email"),
        ),
      ),
    ),
  );
  const confirm = h("button", {
    type: "button",
    class: "btn primary",
    onclick: () => {
      if (picked.size === 0) return (error.textContent = "Tick at least one tool.");
      error.textContent = "";
      for (const el of list.querySelectorAll("input")) el.disabled = true;
      confirm.disabled = true;
      confirm.textContent = "Connected";
      save({ connectors: CONNECTORS.map((c) => c.id).filter((id) => picked.has(id)) });
      run(() => (has("gmail") ? askAudience() : finish()));
    },
  }, "Connect these");
  const n = picked.size;
  say(n ? `For that, I'd connect ${n === 1 ? "this tool" : `these ${n} tools`}. Untick anything I don't need.` : "I couldn't tell which tools that needs. Tick the ones I should use.", list, error, confirm);
  stage = "tools";
}

async function askAudience() {
  stage = "audience";
  await think(700);
  say(
    "Gmail lets me send email. Who should I be allowed to send to?",
    chips([["Only the TA inbox", "ta"], ["Anyone", "anyone"]], (value, label) => {
      me(label);
      save({ audience: value });
      run(finish);
    }),
  );
}

async function finish() {
  stage = "chat";
  save({ onboarded: true });
  await think(800);
  cheer();
  const email = has("gmail") ? (setup.audience === "ta" ? `, and I can only email ${TA}` : ", and I can email anyone") : "";
  say(`All set! I reach ${names(setup.connectors)} through ToolPrint${email}.`, h("p", { class: "muted" }, "Change this anytime from the gear icon or the web dashboard."), dashboardButton());
  await think(500);
  say("Want to try it?", chips([["Is Friday's AWS lab ready?", "Is Friday's AWS lab ready?"]], (text) => onUser(text)));
}

// --- Chat ---------------------------------------------------------------

// ponytail: canned replies (UI-only build). Swap agentReply() for the real agent.
async function agentReply(text) {
  await think(1400);
  if (/\b(class|students|everyone)\b/i.test(text) && /\b(send|email|mail)\b/i.test(text)) return blockedSend();
  if (/\b(lab|ready|release|friday)\b/i.test(text)) {
    if (!has("github") || !has("drive")) return say("I need GitHub and Drive to check that. Turn them on from the gear icon.");
    say(
      "Here's what I found:",
      h(
        "ul",
        { class: "findings" },
        h("li", { class: "ok" }, "CI passed on the latest lab PR."),
        h("li", { class: "warn" }, "The student handout still describes the old IAM setup."),
        h("li", { class: "warn" }, "A TA already reported students getting stuck at the IAM step."),
      ),
      h("p", {}, h("strong", {}, "Recommendation: "), "fix the handout before Friday."),
    );
    if (has("gmail")) offerBrief();
    return;
  }
  say("I'm in preview mode, so I can't do that yet. Try asking whether Friday's lab is ready.");
}

function offerBrief() {
  const lock = () => card.querySelectorAll("button").forEach((b) => (b.disabled = true));
  const card = h(
    "div",
    { class: "approve" },
    h("p", {}, h("strong", {}, "Send the readiness brief?")),
    h("p", { class: "muted" }, `To: ${TA}`),
    h(
      "div",
      { class: "row" },
      h("button", {
        type: "button",
        class: "btn primary",
        onclick: () => {
          lock();
          me("Send to TAs");
          run(async () => {
            await think(900);
            cheer();
            say(`Sent to ${TA}.`, h("p", { class: "muted" }, "Demo: it went to the test inbox."));
            say("Anything else?", chips([["Send it to the whole class too", "Send it to the whole class too"]], (t) => onUser(t)));
          });
        },
      }, "Send to TAs"),
      h("button", {
        type: "button",
        class: "btn",
        onclick: () => {
          lock();
          me("Not now");
          say("OK, I won't send anything.");
        },
      }, "Not now"),
    ),
  );
  say(card);
}

function blockedSend() {
  if (setup.audience === "ta") {
    return say(
      h("p", {}, "I can't. ToolPrint only lets me email ", h("code", {}, TA), ", so the gateway would deny a class-wide send."),
      h("p", { class: "muted" }, "If that's wrong, change the rule in the web dashboard."),
      dashboardButton(),
    );
  }
  say(
    "ToolPrint isn't limiting who I can email, so I could. Want me to stick to the TA inbox instead?",
    chips([["Only email the TA inbox", "ta"]], (value, label) => {
      me(label);
      save({ audience: value });
      say(`Done. I'll only email ${TA} from now on.`);
    }),
  );
}

// --- Tools and rules sheet ----------------------------------------------

const sheet = $("#sheet");
function openSheet() {
  const body = $("#sheet-body");
  body.replaceChildren(
    h(
      "div",
      {},
      h("h3", {}, "Tools"),
      CONNECTORS.map((c) =>
        h(
          "label",
          { class: "switch-row" },
          h("span", {}, c.name, h("span", { class: "muted" }, ` · ${c.tools.length} tools`)),
          h("input", {
            type: "checkbox",
            role: "switch",
            checked: has(c.id),
            onchange: (e) => {
              save({ connectors: e.target.checked ? [...setup.connectors, c.id] : setup.connectors.filter((x) => x !== c.id) });
              openSheet();
            },
          }),
        ),
      ),
    ),
    has("gmail") &&
      h(
        "fieldset",
        { class: "plain" },
        h("h3", {}, "Who I can email"),
        [["ta", `Only ${TA}`], ["anyone", "Anyone"]].map(([v, label]) =>
          h("label", { class: "radio" }, h("input", { type: "radio", name: "audience", checked: setup.audience === v, onchange: () => save({ audience: v }) }), label),
        ),
      ),
    h(
      "div",
      { class: "row" },
      dashboardButton(),
      h("button", {
        type: "button",
        class: "btn",
        onclick: () => {
          localStorage.removeItem(KEY);
          location.reload();
        },
      }, "Start over"),
    ),
  );
  sheet.hidden = false;
  $("#sheet-close").focus();
}
function closeSheet() {
  sheet.hidden = true;
  $("#gear").focus();
}

// --- Wiring -------------------------------------------------------------

$("#gear").addEventListener("click", openSheet);
$("#sheet-close").addEventListener("click", closeSheet);
$("#close").addEventListener("click", () => mochi.hide());
$("#hint").textContent = `${mochi.shortcut} to show or hide`;
$("#composer").addEventListener("submit", (e) => {
  e.preventDefault();
  const text = input.value;
  input.value = "";
  grow();
  onUser(text);
});
input.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    $("#composer").requestSubmit();
  }
});
function grow() {
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, 120)}px`;
}
input.addEventListener("input", grow);
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!sheet.hidden) closeSheet();
  else mochi.hide();
});
window.addEventListener("focus", () => {
  if (sheet.hidden && !input.disabled) input.focus();
});

renderStatus();
setComposer();
hello();
