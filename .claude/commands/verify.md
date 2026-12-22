---
description: Run Fadiva's full verification suite (typecheck, lint, tests, payment smoke test)
---

Verify the Fadiva project is healthy. Run these from the repo root, in order, and report each result plainly (stop and show the failing output if one fails — do not claim success):

1. Confirm Postgres is reachable (`pg_isready -h localhost -p 5432`) and `TEST_DATABASE_URL` names a throwaway database ending in `_test`.
2. `npm run typecheck` and `npm run lint` — must be clean.
3. `npm test` — every unit and integration test must pass. If the integration tests were skipped, say so.
4. Check `.env` has `PAYMENTS_MOCK="1"`, then run `npm run smoke:payment` — it must end with `SMOKE PASS`. If Postgres/mock isn't set up, say so instead of skipping silently.

Do NOT run `next build` while a dev server is running (they share `.next`). If a build is needed, stop dev first, and `rm -rf .next` afterwards before restarting dev.

For changes to pages, checkout, sign-in or permissions, also run `npm run test:e2e` with the dev server stopped.
