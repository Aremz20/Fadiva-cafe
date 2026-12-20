# AI-assisted development — Claude Code setup & onboarding

## Inventory of Claude/AI assets in this repository (verified at handover)

| Asset | Present? | Notes |
|---|---|---|
| `CLAUDE.md` | ✅ **new at handover** | Primary instructions for future sessions. There was **none** before. |
| `.claude/launch.json` | ✅ (pre-existing) | Preview/dev-server config: one entry `web` → `npm run dev` on port 3000 (used by the Claude desktop app's `preview_start`). Originally named `start`; renamed to `web` late in the project. |
| `.claude/commands/verify.md` | ✅ **new at handover** | `/verify` slash command: typecheck + tests + payment smoke test. |
| `.claude/settings*.json` (permissions/hooks/env) | ❌ none | No hooks, permission rules or env were configured. |
| Custom agents / subagents (`.claude/agents/`) | ❌ none | The build used only the built-in tools; no custom agents were defined. |
| Skills (`.claude/skills/`) | ❌ none | |
| MCP servers (`.mcp.json`) | ❌ none | The project does not depend on any MCP server. |
| Claude "memory" notes | ✅ copied | Lived outside the repo at `~/.claude/projects/<project-slug>/memory/`; copied verbatim to [`claude-memory/`](claude-memory/). They are summaries of facts already in these docs. |
| Session transcript | ❌ not preserved | Not exportable from the repo. `DEVELOPMENT_HISTORY.md` + `DECISIONS.md` reconstruct what matters. |

Nothing was omitted: hidden files/dirs were inspected (`ls -A`), and the only dot-entries tracked are `.claude/`, `.env.example`, `.eslintrc.json`, `.gitignore`, `.prettierrc.json`. `.env`, `.next/`, `node_modules/` are intentionally untracked.

## Onboarding a new Claude account / machine

1. `git clone` the repo; open Claude Code **at the repo root** so `CLAUDE.md` and `.claude/` load automatically.
2. Install per [DEVELOPMENT.md](DEVELOPMENT.md); create `.env` from `.env.example`.
3. (Optional) restore the old memory: copy `docs/claude-memory/*.md` into `~/.claude/projects/<slug-of-your-project-path>/memory/` (slug = the absolute path with `/` and spaces turned into `-`). Not required — everything in them is in `docs/`.
4. Start with the prompt below.
5. If you use the Claude desktop app's preview feature, `.claude/launch.json` already defines the `web` server.

The previous environment also had these connectors available in the owner's Claude account (Vercel, Supabase, Cloudflare, Sentry, Figma, Windsor.ai, Claude Docs). **The project does not use any of them**, but Vercel (deploy/env/logs) and Sentry (error monitoring) would be natural for the go-live phase if the new account has them. Don't assume they're connected.

## Suggested starter prompt for the next session

```
You are taking over the Fadiva project (Next.js + Prisma ordering site for a Nigerian
supermarket/café/restaurant). Read CLAUDE.md, then docs/HANDOVER.md, docs/KNOWN_ISSUES.md and
docs/ROADMAP.md. Confirm you can run: npm install, npm run typecheck, npm test and (with
PAYMENTS_MOCK=1 and a local Postgres) npm run smoke:payment. Then implement ROADMAP Phase A
items A1–A5, one commit each, with tests. Never use live payment credentials or set
PAYMENT_ENV=live. Ask me before: going live, changing fee/pricing rules, adding customer
accounts, or any destructive DB change.
```

## Working agreements for AI agents here

- Verify with real commands before saying "done"; paste failures honestly.
- Look at UI changes in a browser at **mobile width first**.
- Keep docs in sync (`docs/` + `CLAUDE.md`), record new decisions in `DECISIONS.md`.
- Treat provider integrations as **unverified** until tested against real sandboxes.
- Don't run `next build` while the dev server is running (shared `.next`).
- Commit messages: short imperative subject, explanatory body. Add the attribution trailer your tooling requires.

## Ideas for further AI tooling (NOT created — suggestions only)

- A **payments-reviewer** subagent that audits changes under `src/server/payments/` against the invariants in `CLAUDE.md`.
- A **PreToolUse hook** blocking edits/commits of `.env*` and any string matching live-key patterns.
- A `/db-reset` command wrapping `prisma migrate reset` + seed with a local-DB-only safety check.
- A Playwright MCP/skill for the checkout E2E suite.
