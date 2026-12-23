# Handover

22 December 2026, branch `production-readiness`. Read this first, then [PRODUCTION_READINESS.md](PRODUCTION_READINESS.md).

## Where things stand

The site and dashboard are complete and tested on a local stack with simulated payments. **A test copy runs at https://fadiva-cafe.vercel.app. No live credential was used. Monnify transfers work on its real sandbox; OPay is not used at launch.** What remains needs accounts, keys and content from the owner.

## What changed

### Security problems found and fixed

1. **Every order was public.** Anyone could read all orders, with names, without signing in, by asking for a dashboard page without its layout. Confirmed by running the original code. The middleware meant to guard `/admin` had never run: Next.js ignores `middleware.ts` in the project root when the app lives in `src/`.
2. **Mock payments could run in production**, letting anyone mark an order paid. The app now refuses to build or start.
3. **Order pages opened by guessable number**, showing name, phone and address. They now open by a 256-bit secret link. `/track` also accepted `%` as an email and opened any order.
4. **Staff limits had gaps.** Staff could edit another section's products by claiming it as their own, and saw every section's orders, payments, customers and exports. Every page, action and download now checks for itself.
5. **An unpaid order could be marked paid** by a staff member posting the status.
6. **Forged webhooks could block real ones.** They were stored under the real payment's id.
7. **Sign-in:** the rate limit could be bypassed, `callbackUrl` could send staff to another site, removed staff kept working sessions, and Google sign-in could take over accounts (removed).
8. **Known default passwords** could be seeded into a shared database. The seed now refuses anything that is not local.
9. 27 known vulnerabilities in dependencies, 7 of them critical. Now 0.

### Payment bugs that would have broken real payments

- **OPay:** wrong webhook signature method, so every genuine webhook would have been rejected; wrong field in the create request; wrong id in status checks; wrong sandbox address.
- **Monnify:** amounts arrive as text, so every payment would have been judged the wrong amount.
- Failed webhooks were answered "OK" and never retried. A second attempt reused the first one's reference, which providers refuse.
- Money arriving after an order was cancelled vanished silently. It is now flagged for a refund.

### Added

WhatsApp checkout with attendant confirmation · stock held while an order is unpaid, with expiry · refund recording · Resend, Termii and Cloudflare R2 · photo uploads · category and pickup-location editors · password change and reset · order, payment and report downloads · scheduled payment checks · privacy, terms, delivery, refund and contact pages · error reporting · CI workflow.

### Other bugs fixed

Lagos time everywhere (it used UTC) · carts re-priced when reopened · "Order again" works · saving a product no longer overwrites stock · "Available" can be unticked · forms keep what you typed after an error · catalogue no longer wider than a phone screen · missing pages answer 404 · several contrast failures in the dashboard.

## Database

One new migration, `20261222120000_production_hardening`. It only adds. Existing orders get private links, unpaid ones get an expiry, negative stock is set to 0 with a log entry, and staff invites already sent keep working. Apply it **before** releasing the code: `npm run prisma:deploy`.

## Results on the final code

| Check | Result |
|---|---|
| `npm run typecheck`, `npm run lint` | Clean |
| `npm test` | 229 pass |
| `npm run test:e2e` | 42 pass (21 phone, 21 desktop) |
| `npm run smoke:payment` | SMOKE PASS (simulated providers) |
| `npm run build` | Passes; refuses mock payments |
| `npm audit` | 0 vulnerabilities |

Details and gaps: [TESTING.md](TESTING.md).

## First hour on this project

```bash
npm ci && cp .env.example .env
# Postgres 14+ with a role that may create databases: see DEVELOPMENT.md
npm run prisma:deploy && npm run db:seed
npm run dev          # http://localhost:3000, staff at /login
npm run check        # typecheck, lint, tests
```

## Rules that protect the money

These are in [`CLAUDE.md`](../CLAUDE.md) and enforced by tests. Do not relax them without the owner.

1. Money is whole kobo. Never decimals.
2. The server prices every order. Prices from the browser are ignored.
3. Only `applyVerifiedPayment()` marks an order paid, after the provider confirms the exact amount.
4. `PAYMENT_ENV=live` needs the owner's written sign-off.
5. Customers never need an account.
