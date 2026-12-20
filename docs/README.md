# Fadiva — documentation index

| Doc | Read it when you want to… |
|---|---|
| [HANDOVER.md](HANDOVER.md) | **Start here.** Current state, what's real vs. unverified, first-day checklist, what must be transferred outside git. |
| [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md) | Understand the business, users, product vision and intended end state. |
| [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) | See how the pieces fit: layers, diagrams, data flows, module map. |
| [FEATURES.md](FEATURES.md) | Know exactly what is **built / partial / not built**. |
| [DATABASE.md](DATABASE.md) | Models, relations, enums, money conventions, **unused** schema. |
| [API_AND_ROUTES.md](API_AND_ROUTES.md) | Every page, route handler and server action, with auth requirements. |
| [INTEGRATIONS.md](INTEGRATIONS.md) | OPay, Monnify, notifications, storage — status and how each works. |
| [AUTH_AND_SECURITY.md](AUTH_AND_SECURITY.md) | Auth model, RBAC, security controls and their gaps. |
| [ENVIRONMENT.md](ENVIRONMENT.md) | Every env var: purpose, required/optional, gotchas. |
| [DEVELOPMENT.md](DEVELOPMENT.md) | Set up a machine, run, debug, common failures. |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Hosting plan and the sandbox → live checklist. |
| [TESTING.md](TESTING.md) | What is tested, how, and the gaps. |
| [DECISIONS.md](DECISIONS.md) | Why things are the way they are (ADR log). |
| [DEVELOPMENT_HISTORY.md](DEVELOPMENT_HISTORY.md) | How the project was built, step by step. |
| [KNOWN_ISSUES.md](KNOWN_ISSUES.md) | Verified defects, risks and tech debt, prioritised. |
| [ROADMAP.md](ROADMAP.md) | What is left to go live, in priority order. |
| [AI_DEVELOPMENT.md](AI_DEVELOPMENT.md) | Claude Code setup in this repo; how to onboard a new Claude account. |
| [claude-memory/](claude-memory/) | Verbatim copy of the previous Claude session's memory notes. |

Root files: [`../README.md`](../README.md) (setup + payments + security summary), [`../CLAUDE.md`](../CLAUDE.md) (agent instructions), [`../.env.example`](../.env.example).

> Every claim in these docs was checked against the code at handover (HEAD of `main`). Where something is **not verified** (e.g. real provider APIs) the doc says so explicitly.
