# Known issues, risks & technical debt

Every item below was **verified in the code** at handover unless marked *(unverified)*. Priorities: **P0** = must fix before any real deployment/money · **P1** = fix before launch · **P2** = should fix · **P3** = nice to have.

## P0

### P0-1 — Mock payments have no production guard
`paymentsMockEnabled = PAYMENTS_MOCK && !isLive` (`src/env.ts:74`). If a deployment has `PAYMENT_ENV=sandbox` and `PAYMENTS_MOCK=1`, the page `/checkout/mock/...` and the **unauthenticated** server action `decideMockPayment` let *anyone* mark any order paid with no money moving.
**Fix:** throw at boot (or force `false`) when `NODE_ENV==='production'` and `PAYMENTS_MOCK==='1'`; also 404 the mock route in production. Add a test.

### P0-2 — Real OPay/Monnify integrations are unverified
`opay.ts`/`monnify.ts` were written from provider documentation and have only ever run against the mock. Amount units (OPay), webhook signature serialisation (OPay re-stringifies `payload`), Monnify signature scheme and the verify identifier are assumptions. See [INTEGRATIONS.md](INTEGRATIONS.md). **Nothing can go live until verified with real sandbox accounts.**

### P0-3 — Well-known default admin/staff passwords
`prisma/seed.ts` falls back to `ChangeMe!Admin1` / `ChangeMe!Staff1` (printed in README and the seed's log line). Seeding any shared/production DB without `SEED_*_PASSWORD` creates known credentials. **Fix:** make the seed refuse non-local DBs without explicit passwords (or generate random ones and print once).

## P1

### P1-1 — A webhook that fails mid-processing is never retried
`ingestWebhook` stores the `PaymentWebhookEvent` row *before* `confirmPaymentByReference`. If that throws (e.g. provider `verify()` network error), the route catches it and returns **HTTP 200** (`route.ts` comment says "we log + reconcile" but **no reconcile job exists**). A provider retry would find the existing row and be treated as a duplicate (`deduped`). Recovery then depends on the customer hitting the return page. Customer is charged; order stays `PENDING_PAYMENT`.
**Fix:** only treat an event as duplicate when `processedAt` is set; return 5xx on processing errors so providers retry; add a scheduled reconciliation that calls `confirmPaymentByReference` for `PENDING` transactions older than N minutes; add an admin "re-check payment" button.

### P1-2 — Order confirmation page leaks customer PII
`/checkout/confirmation/{orderNumber}` renders by order number only. Numbers are sequential (`FDV-YYYYMMDD-NNNN`). Anyone can enumerate and read name, email, phone and delivery address (`getOrderByNumber` has no ownership check). `/checkout/payment/{orderNumber}` is similarly open (items/totals only, but anyone can start a payment attempt on someone else's order). `/track` correctly requires the email.
**Fix:** require the email (or a random unguessable token/`publicId` stored on the order) for confirmation/payment pages; consider non-sequential order numbers. Relevant to NDPR/privacy compliance.

### P1-3 — No timezone handling (server-local time everywhere)
`date-fns` calls use the server's TZ: pickup slot generation & labels (`src/server/pickup.ts`), order-number date and per-day sequence (`orders.ts`), dashboard/report day boundaries (`admin/dashboard.ts`, `reports.ts`). Vercel runs UTC; the business is Africa/Lagos (UTC+1). Opening hours would be shown/validated an hour off and "today" rolls over at 01:00 WAT.
**Fix:** centralise a `BUSINESS_TZ='Africa/Lagos'` helper (e.g. `date-fns-tz`) and use it for all of the above; test with fixed clocks.

### P1-4 — Pending orders never expire; stock oversell window
Stock is deducted only when payment is confirmed (`markOrderPaid`, no floor check), so two buyers can both pay for the last unit; `PENDING_PAYMENT` orders live forever (they inflate "awaiting payment"). **Fix:** expiry job that cancels/abandons stale pending orders; guard the decrement (`WHERE stockOnHand >= qty`) and handle the failure (refund-flag/notify); optionally reserve stock briefly.

### P1-5 — Customers receive no notifications
Only console logging; real drivers throw and the error is swallowed (`Promise.allSettled`), so enabling them would silently do nothing. Phone numbers aren't normalised to E.164. Staff-invite links aren't emailed.

### P1-6 — Rate limiting is ineffective in production
In-memory `Map` per instance (serverless ⇒ per invocation container); `RATELIMIT_REDIS_*` unused; client IP taken from `x-forwarded-for` unvalidated; `/join` and `/track` (email/order enumeration) unthrottled.

### P1-7 — No image upload; storage unused
Admins can only paste an image URL. S3 driver not implemented; local driver unusable on Vercel.

### P1-8 — No legal/trust pages
No privacy policy, terms, refund/delivery policy, contact page, or cookie/consent handling.

## P2

- **Staff section scoping is incomplete:** `updateOrderStatus`, `flagTransaction`, orders/payments/customers/reports/CSV are open to every STAFF regardless of `sectionScopes`.
- **Option IDs change on every product save** (`saveProduct` deletes & recreates option groups). Carts holding old option-value IDs then fail checkout for *required* options ("Choose …") or silently drop *optional* ones so the charged price differs from what the cart showed.
- **Unused schema / deps / env:** `Account`, `Session`, `VerificationToken`, `Address`, `DeliveryZone`, `User.adminNotes`, `Settings.{taxPercent,serviceChargePercent,activePaymentProviders,paymentEnvDisplay}`, `@auth/prisma-adapter`, `OPAY_WEBHOOK_SECRET`, `MONNIFY_WEBHOOK_SECRET`, `RATELIMIT_REDIS_*`, `S3_*`. The original brief's "tax/service charge" and "delivery zones" are therefore not implemented.
- **Auth:** `next-auth@5.0.0-beta.25` (beta); DB query on every `jwt()` call; no password reset, 2FA, lockout; hosted-env `AUTH_URL/TRUST_HOST` untested; no security headers/CSP.
- **Monnify** requests a new access token on every API call (latency/rate-limit risk).
- **OPay/Monnify `customer.email` fallback** `orders@fadiva.example` if an order somehow lacks an email.
- **Refunds:** only flagged; `REFUNDED` never set; no reconciliation of provider-side refunds.
- **Order number** = today's count + 1 (race resolved only by unique-constraint retry ×3; deleting orders can reuse numbers).
- **Pickup slots are computed at page render** — stale if the tab stays open; capacity per slot isn't limited.
- **Delivery:** no address validation, no delivery area restriction, ETA is static text.
- **Reports** aren't exportable; no audit-log viewer. **`/admin/customers` loads every order into memory** (`listCustomers`, no limit/pagination) and groups in JS — will degrade as orders grow; payments list is capped at 200 rows (CSV 5000).
- **Accessibility** never audited (contrast of muted text on charcoal, keyboard flow of the checkout stepper, admin tables).
- **Admin 404/forbidden** renders the dark storefront-themed Next default; there are no `loading.tsx`/`error.tsx` boundaries.
- **Prisma:** `package.json#prisma.seed` is deprecated (move to `prisma.config.ts` before Prisma 7).
- **No CI, monitoring, backups, e2e tests** (see TESTING/DEPLOYMENT).
- *(unverified)* `npm audit` results and Node 26 compatibility of all dependencies in CI/hosting (dev machine used Node 26; engines say ≥20 — use an LTS in prod).

## P3

- Home/section tiles reuse generic section glyphs; featured strip shows ≤6 items; no sorting/price filters; no product image zoom/gallery.
- Reports use naive `naira` rounding (`Math.round(kobo/100)`) in chart/category tables (loses kobo; fine for display).
- `ORDER_STATUS_LABEL`, `PAID_STATUSES`, nav config etc. are spread across files — could be consolidated.
- `.claude/launch.json` preview config is named `web` (was `start`).
