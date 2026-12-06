# ToolPrint

ToolPrint shows what your AI assistant can do with its connected tools, lets you narrow that access, and proves the workflow still works afterwards. See [docs/proj-brief.md](docs/proj-brief.md).

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
npm run check    # self-check for the recipient rule and tool suggestions
```

## What's here

| Path | What it does |
|---|---|
| `app/page.tsx` | Onboarding with Mochi, the companion: workflow → suggested tools → who can receive email → connect Kiro Web, Codex or Claude Code |
| `app/dashboard/page.tsx` | Manual setup: turn connectors on or off, choose the recipient rule, run before/after checks, publish |
| `components/mochi-chat.tsx` | Chat with Mochi by text or voice. Mochi runs the same dashboard actions: explains access, restricts sends, runs checks, publishes after you confirm |
| `lib/api.ts` | The contract with the gateway: types, the recipient check, and mocked calls |
| `lib/hooks.ts` | Setup saved in localStorage, plus a small loading hook |
| `components/` | The companion and shared UI |

## Connecting the real gateway

Everything in `lib/api.ts` runs in the browser for now, so the UI demos on its own. When the gateway is ready, replace the bodies of `getConnectors`, `runChecks` and `publishRule` with `fetch()` calls to its routes, and keep the types. The UI points assistants at `<this host>/mcp`, so the gateway can live in this app as `app/mcp/route.ts`.

## Optional: desktop companion

The demo uses the web app. `desktop/` holds an experimental Electron version of Mochi that isn't started by default.

Mochi is a floating mascot that stays on your desktop. Click it, or press ⌘⇧Space (Ctrl+Shift+Space on Windows), to open the chat. On first launch, Mochi asks about your workflow, suggests the tools you need, and asks who it may email. Drag Mochi to move it. Right-click Mochi, or use the tray icon, to open the web dashboard or quit.

```bash
cd desktop
npm install
npm start        # set TOOLPRINT_URL to point "Open web dashboard" somewhere other than localhost:3000
```

This build is UI only: Mochi's replies are canned. Swap `agentReply()` in `desktop/src/panel.js` for the real agent.
