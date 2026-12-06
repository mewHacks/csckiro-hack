# Repository Guidelines

## Project Structure & Module Organization

- Next.js routes live in `app/`, shared React components in `components/`, frontend mocks in `lib/`, and mascot assets in `public/`.
- `toolprint/` contains the Python MCP gateway, SQLite mail store, and lecturer dashboard. See `tests/` for gateway tests, `fixtures/` for synthetic data, and `scripts/` for demo helpers.
- `desktop/` contains the optional Electron companion.

## Build, Test, and Development Commands

- Run `npm ci` to install dependencies and `npm run dev` to serve the web app on port 3000.
- Run `npm run build` for a production build and `npm start` to serve it.
- Run `npm run lint` for ESLint and `npm run check` for frontend rule checks.
- Install Python dependencies with `uv sync --frozen --python 3.11`. Follow the [README](README.md) for gateway credentials and startup.
- From `desktop/`, run `npm install` and `npm start` to launch Electron.

## Coding Style & Naming Conventions

Indent TypeScript and TSX with two spaces and Python with four. Use PascalCase for React components, camelCase for frontend helpers, and snake_case for Python modules and functions.

## Testing Guidelines

Run `.venv/bin/pytest -q`. Use `tests/test_*.py` and `test_*` functions for gateway regressions. For policy changes, cover allowed and denied recipients and verify the resulting SQLite deliveries. The repository defines no coverage threshold. Extend `lib/check.mjs` for frontend rule or suggestion regressions.

## Commit & Pull Request Guidelines

Use a short imperative subject such as `Document the prototype workflow`. History also uses prefixes such as `fix(desktop):`. In PRs, summarize the behavior change, list checks run, link related issues when available, and include screenshots for UI changes.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
