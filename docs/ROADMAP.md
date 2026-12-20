# Roadmap — what is left to go live

Ordered by dependency and risk. Items reference [KNOWN_ISSUES.md](KNOWN_ISSUES.md) IDs. "Owner" = needs input/approval from the business owner.

## Phase A — Safety fixes that need no external input (do first)

| # | Task | Acceptance |
|---|---|---|
| A1 | Production guard for `PAYMENTS_MOCK` (P0-1); 404 mock route in prod | App refuses to start / mock disabled when `NODE_ENV=production`; unit test |
| A2 | Seed hardening (P0-3) | Seeding a non-local DB without explicit passwords aborts |
| A3 | Confirmation/payment pages require email or unguessable token (P1-2) | Visiting `/checkout/confirmation/<n>` without proof shows nothing personal |
| A4 | Webhook reliability (P1-1): dedupe on `processedAt`, 5xx on failure, reconcile job + admin "re-check payment" | Kill `verify()` mid-webhook in a test → provider retry completes the order |
| A5 | Business timezone `Africa/Lagos` everywhere (P1-3) | Tests with fixed clocks across UTC/WAT boundary |
| A6 | Pending-order expiry + guarded stock decrement (P1-4) | Stale pending orders auto-cancel; concurrent last-unit test doesn't oversell silently |
| A7 | CI (GitHub Actions): typecheck, test, lint, build (+ Postgres service for smoke) | Green check on PRs |

## Phase B — Make payments real (needs credentials — Owner)

1. Obtain **sandbox** credentials: OPay (merchant ID, public/private keys) and Monnify (API key, secret, contract code).
2. Set them with `PAYMENTS_MOCK=0`; verify/fix every assumption listed in [INTEGRATIONS.md](INTEGRATIONS.md) against the providers' current docs (P0-2).
3. Capture real sandbox payloads as test fixtures; add tests.
4. Test matrix on a deployed staging URL: success, failure, abandon, altered amount, duplicate/late/early webhooks.
5. Owner reviews results → sign-off. **Do not touch live keys before this.**

## Phase C — Production foundation

1. Choose/provision Postgres (VPS vs Neon) — Owner decision; enable backups.
2. Vercel project + env vars + domain (Namecheap DNS) + HTTPS ([DEPLOYMENT.md](DEPLOYMENT.md)).
3. Shared rate limiter (Upstash/Redis), trusted client-IP handling, throttle `/join` and `/track` (P1-6).
4. Error monitoring, uptime checks, log drain, DB backup restore drill.
5. Security headers/CSP; confirm Auth.js host settings (`AUTH_URL`/trust host); rotate `AUTH_SECRET`.

## Phase D — Content & media (Owner supplies data)

1. Real café/restaurant menu ("Delight Menu") with prices, categories, options (sauces, sweetness, sizes…).
2. Supermarket catalog (SKUs, barcodes, units, pack sizes, stock, thresholds) — consider a CSV import tool.
3. Pickup location address/phone/hours; support email/phone; business name/tagline/address in Settings.
4. Product photos + **upload UI** (S3-compatible storage driver, image optimisation) (P1-7).
5. Remove placeholder seed data from production.

## Phase E — Customer communications

1. Implement Resend (email) and Termii (SMS) drivers; E.164 phone normalisation; surface driver failures (don't swallow) (P1-5).
2. Order confirmation + status-change messages with `/track` link; send staff invites by email.
3. Optionally: admin-visible notification log.

## Phase F — Compliance & trust

Privacy policy, terms, delivery/refund policy, contact page, cookie notice (NDPR) (P1-8); verify copy ("prices subject to change", packaging fee) with the owner.

## Phase G — Product completeness (as owner prioritises)

- Pickup-hours & location editor in admin; multiple locations.
- Delivery zones/fees if the flat fee is insufficient (`DeliveryZone` exists).
- Tax/service charge (Settings columns exist) and discounts/promo codes (`calculateOrderTotal` already supports a discount amount).
- Close staff-scoping gaps (orders/payments/reports per section) (P2).
- Stable option IDs when editing products (P2) — update options in place instead of delete/recreate.
- Reports: export, date range picker; audit-log viewer; customers pagination.
- Refund tracking via provider APIs (set `REFUNDED`).
- Remove or implement unused schema (`Address`, `Account`, …), unused deps/env vars.
- Accessibility audit (axe/Lighthouse), SEO (sitemap, robots, structured data), performance budget, Playwright E2E suite.
- Replace `next-auth` beta with a stable release when available; move Prisma seed config to `prisma.config.ts`.

## Phase H — Go-live (Owner sign-off gates)

Follow the **Sandbox → LIVE checklist** in [DEPLOYMENT.md](DEPLOYMENT.md): live credentials in the host only → `PAYMENT_ENV=live` → register live webhooks → one small real transaction per provider → refund it → launch → monitor.

## Suggested next session (concrete)

> Read `CLAUDE.md`, `docs/HANDOVER.md`, `docs/KNOWN_ISSUES.md`. Implement Phase A items A1–A5 with tests, keeping `npm run typecheck && npm test && PAYMENTS_MOCK=1 npm run smoke:payment` green. Commit per item. Then stop and report; do not touch live payment credentials.
