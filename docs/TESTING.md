# Testing

| Command | What it runs | Needs |
|---|---|---|
| `npm run check` | Typecheck, lint, unit and integration tests | Postgres for integration |
| `npm run test:unit` | 144 tests, no database | – |
| `npm run test:integration` | 85 tests against real Postgres | `TEST_DATABASE_URL`, name ending in `_test` |
| `npm run test:e2e` | 20 browser tests, each on a phone and a desktop size | Postgres; `npx playwright install chromium`, or `PW_CHANNEL=chrome` to use your own Chrome |
| `npm run smoke:payment` | One payment through each provider, plus wrong amounts and repeats | Local database, `PAYMENTS_MOCK=1` |

Test databases are **emptied** on every run. The setup refuses a name that does not end in `_test`. CI (`.github/workflows/ci.yml`) runs all of this on every pull request, plus a production build, a check that a build with mock payments fails, and `npm audit`.

Do not run `test:e2e` or a build while `npm run dev` is running: they share `.next`. On a small machine, run one project at a time (`--project=phone`).

## What is covered

- **Unit:** kobo arithmetic and totals; OPay and Monnify requests, statuses, signatures (including OPay's own published example) and amounts; every unsafe production setting; Lagos dates; phone numbers; the WhatsApp message; CSV; security policy; seed safety.
- **Integration:** order pricing, options and stock; many buyers after the last unit; expiry; late, duplicate, forged, underpaid and overpaid payments; provider outages; refunds; WhatsApp confirmation; each staff permission; exports; rate limits; photo uploads.
- **Browser:** the ten-step customer journey and seven-step admin journey from the brief; WhatsApp checkout; tracking and privacy; signed-out access; staff limits; invitations; 31 pages checked for sideways scrolling, console errors and WCAG 2.1 AA.

## Results, 22 December 2026

All pass: 144 unit, 85 integration, 40 browser runs, smoke test, typecheck, lint, build.

To check the tests themselves, six protections were removed one at a time. Tests failed every time: overselling (3 failures), underpayment (3), repeated webhook (1), forged webhook (4), staff acting on mixed orders (3), mock payments in production (6).

Checked by hand on a production build: security headers, launch from an empty database, old data after migration, a database outage, and signed-out requests for each admin page.

## Not covered

- Real OPay, Monnify, Resend, Termii and R2.
- Vercel, its scheduler, and the CI workflow itself (it has not run on GitHub yet).
- Safari, Firefox and physical phones. Screen readers by hand. Load.
