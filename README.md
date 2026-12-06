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
| `app/page.tsx` | Onboarding with Pip, the companion: workflow → suggested tools → who can receive email → connect Kiro Web, Codex or Claude Code |
| `app/dashboard/page.tsx` | Manual setup: turn connectors on or off, choose the recipient rule, run before/after checks, publish |
| `lib/api.ts` | The contract with the gateway: types, the recipient check, and mocked calls |
| `lib/hooks.ts` | Setup saved in localStorage, plus a small loading hook |
| `components/` | The companion and shared UI |

## Connecting the real gateway

Everything in `lib/api.ts` runs in the browser for now, so the UI demos on its own. When the gateway is ready, replace the bodies of `getConnectors`, `runChecks` and `publishRule` with `fetch()` calls to its routes, and keep the types. The UI points assistants at `<this host>/mcp`, so the gateway can live in this app as `app/mcp/route.ts`.
