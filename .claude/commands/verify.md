---
description: Run Fadiva's full verification suite (typecheck, unit tests, payment smoke test)
---

Verify the Fadiva project is healthy. Run these from the repo root, in order, and report each result plainly (stop and show the failing output if one fails — do not claim success):

1. `npm run typecheck` — must be clean.
2. `npm test` — all Vitest tests must pass (31 at handover).
3. Confirm Postgres is reachable (`pg_isready -h localhost -p 5432`) and `.env` has `PAYMENTS_MOCK="1"`, then run `npm run smoke:payment` — it must end with `SMOKE PASS`. If Postgres/mock isn't set up, say so instead of skipping silently.

Do NOT run `next build` while a dev server is running (they share `.next`). If a build is needed, stop dev first, and `rm -rf .next` afterwards before restarting dev.
