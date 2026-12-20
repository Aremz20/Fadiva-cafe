# Fadiva

Online ordering for **Fadiva — Supermarket & Café**: one brand spanning a
supermarket, a café and a restaurant, with a single mixed cart, guest checkout,
Nigerian payments (OPay + Moniepoint/Monnify) and a role-gated admin dashboard.

- **Stack:** Next.js 15 (App Router) · TypeScript · Tailwind CSS · PostgreSQL · Prisma · Auth.js v5
- **Currency:** Nigerian Naira. All money is stored as **integer kobo** (₦1 = 100 kobo) and formatted `₦1,234.00` at the edges — see [`src/lib/money.ts`](src/lib/money.ts).
- **Customers never create an account** — they check out with an email and track orders at `/track`. `/login` is staff/admin only.

> **Taking over this project?** Start with [`docs/HANDOVER.md`](docs/HANDOVER.md) and [`CLAUDE.md`](CLAUDE.md). The full knowledge base is indexed in [`docs/README.md`](docs/README.md).

---

## 1. Prerequisites

- Node.js ≥ 20
- A PostgreSQL 14+ database (local, Docker, or a managed host — Neon/Supabase/Railway)

## 2. Setup

```bash
npm install
cp .env.example .env          # then edit .env (see §3)
npm run prisma:migrate        # creates the schema (dev: also names the migration)
npm run db:seed               # placeholder catalog + admin user + pickup location
npm run dev                   # http://localhost:3000
```

Seed creates:

| Login | Password (override with `SEED_ADMIN_PASSWORD` / `SEED_STAFF_PASSWORD`) | Role |
|---|---|---|
| `admin@fadiva.example` | `ChangeMe!Admin1` | ADMIN (all sections) |
| `stock@fadiva.example` | `ChangeMe!Staff1` | STAFF (Supermarket only) |

Optional demo data for the dashboard/reports:

```bash
PAYMENTS_MOCK=1 npm run seed:demo-orders
```

### Local PostgreSQL with Docker

```bash
docker run --name fadiva-pg -e POSTGRES_USER=fadiva -e POSTGRES_PASSWORD=fadiva \
  -e POSTGRES_DB=fadiva -p 5432:5432 -d postgres:16
```

Then `DATABASE_URL="postgresql://fadiva:fadiva@localhost:5432/fadiva?schema=public"`.

## 3. Environment variables

Full list with descriptions is in [`.env.example`](.env.example). The essentials:

| Var | Notes |
|---|---|
| `NEXT_PUBLIC_APP_URL` | Public origin — used to build payment redirect & webhook URLs |
| `DATABASE_URL` | Pooled connection string |
| `DIRECT_DATABASE_URL` | Non-pooled URL for `prisma migrate` (serverless Postgres) |
| `AUTH_SECRET` | `openssl rand -base64 32` |
| `STORAGE_DRIVER` | `local` (writes `/public/uploads`) or `s3` (interface is ready; S3 client is a TODO in `src/server/storage/`) |
| `NOTIFICATIONS_EMAIL_DRIVER` / `_SMS_DRIVER` | `console` by default; `resend` / `termii` implementations are stubbed in `src/server/notifications/` |
| `PAYMENT_ENV` | `sandbox` \| `live` — see §6 |
| `PAYMENTS_MOCK` | `1` = simulate the hosted checkout locally (see §5). **Must be `0` in production.** |

Payment credentials (`OPAY_*`, `MONNIFY_*`) are **server-side only** and never bundled to the client.

## 4. Scripts

| Command | Purpose |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest — money math, order totals, payment provider abstraction |
| `npm run smoke:payment` | End-to-end payment pipeline against your local DB (OPay + Monnify + underpayment rejection + idempotency) |
| `npm run prisma:migrate` / `prisma:deploy` / `prisma:studio` | Prisma |
| `npm run db:seed` | Seed catalog + users |
| `npm run seed:demo-orders` | Add sample paid orders |

## 5. Payments architecture

```
checkout ──▶ createPendingOrder ──▶ Order(PENDING_PAYMENT)
                                        │
 customer picks OPay / Moniepoint ──▶ initiatePaymentForOrder
                                        │  creates PaymentTransaction, calls provider.initiate()
                                        ▼
                             provider hosted checkout page
                              │                     │
                   browser redirect          webhook POST
              /checkout/return?ref=…    /api/payments/{opay|monnify}/webhook
                              │                     │
                              └──────┬──────────────┘
                                     ▼
                       confirmPaymentByReference()   ← idempotent, runs from BOTH paths
                         1. verify signature (webhook only)
                         2. record PaymentWebhookEvent  (unique [provider, eventId] ⇒ dedupe)
                         3. provider.verify()  — server-side status query, never trust the redirect
                         4. amount check: paid == asked  (rejects tampering)
                         5. Order PENDING_PAYMENT → RECEIVED  exactly once
                         6. draw down tracked stock, notify customer
```

- **Abstraction:** every provider implements `PaymentProvider` (`initiate` / `verify` / `handleWebhook`) in [`src/server/payments/`](src/server/payments/). Checkout & order code never import a concrete provider.
- **`PaymentTransaction`** is a separate audit/reconciliation ledger (raw request/response payloads kept). **`PaymentWebhookEvent`** is the idempotency log.
- **Local testing without credentials:** set `PAYMENTS_MOCK=1`. The provider HTTP is replaced by a simulated hosted-checkout page (`/checkout/mock/...`) with Pay / Fail / Abandon buttons; the real webhook + verify + order code all still run.

## 6. Switching OPay / Monnify from sandbox to live

> **Do not do this until sandbox testing is signed off.** Live merchant accounts exist for this project.

1. Confirm sandbox is fully working: `npm run smoke:payment` passes, and a manual `PAYMENTS_MOCK=0` run with **real sandbox credentials** completes a test payment through each provider (webhook received, order → `RECEIVED`, amounts matched in `/admin/payments`).
2. In the provider dashboards, register the production webhook URLs:
   - `https://<your-domain>/api/payments/opay/webhook`
   - `https://<your-domain>/api/payments/monnify/webhook`
3. In the host (e.g. Vercel) environment:
   - Set `OPAY_MERCHANT_ID`, `OPAY_PUBLIC_KEY`, `OPAY_PRIVATE_KEY`, `OPAY_WEBHOOK_SECRET` to the **live** values.
   - Set `MONNIFY_API_KEY`, `MONNIFY_SECRET_KEY`, `MONNIFY_CONTRACT_CODE`, `MONNIFY_WEBHOOK_SECRET` to the **live** values.
   - Set `PAYMENT_ENV=live`.
   - Ensure `PAYMENTS_MOCK` is unset / `0`.
4. Redeploy. The base URLs switch automatically (`*_BASE_URL_LIVE`).
5. Verify in the app: `/admin/settings` → "Payment environment" shows **LIVE**.
6. Do a **small real transaction** end-to-end and refund it from the provider dashboard.

The `PAYMENT_ENV` switch is intentionally an environment variable, not a dashboard toggle, so live keys can't be activated from the admin UI.

> ⚠️ The OPay and Monnify request/endpoint shapes in `src/server/payments/{opay,monnify}.ts` follow each provider's published docs but should be re-checked against the live dashboard during sandbox sign-off — both providers revise details periodically. All of it is contained in those two files.

## 7. Deployment

- **App:** Vercel (or any Node host). `npm run build` runs `prisma generate` first.
- **Database:** Namecheap has no managed Postgres — run Postgres on a Namecheap VPS (`DATABASE_URL` with `?sslmode=require`) or use a managed instance (Neon free tier). The app only needs a connection string.
- Run migrations on deploy: `npm run prisma:deploy`.
- Set every variable from `.env.example` in the host's environment.
- `/public/uploads` is writable only on a persistent filesystem; for Vercel, switch `STORAGE_DRIVER=s3` and finish the S3 client in `src/server/storage/`.

## 8. Project layout

```
prisma/schema.prisma        data model (all 3 sections, orders, payments, inventory, settings)
src/lib/                     money, order-total, cart store, sections, rate-limit  (pure, tested)
src/server/payments/         PaymentProvider abstraction + OPay + Monnify + mock + orchestration
src/server/                  catalog, orders, settings, notifications, storage, admin/*
src/app/(storefront)/        home, /supermarket /cafe /restaurant, product, cart, checkout, /track
src/app/admin/               role-gated dashboard: orders, catalog, inventory, payments, reports, staff, settings
src/app/api/payments/…       webhook receivers (Node runtime, raw body)
tests/                       vitest
scripts/                     smoke-payment, seed-demo-orders
```

## 9. Security notes

- Passwords hashed with bcrypt (cost 12). Sessions are JWT; `/admin` gated in edge middleware.
- Checkout re-prices the entire cart from the database — client-supplied prices are ignored.
- Login, checkout and payment-start are rate-limited by an **in-memory, per-instance** limiter. A shared Redis limiter is **not implemented yet** (`RATELIMIT_REDIS_*` are reserved, unused) — see [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md).
- Webhook handlers verify HMAC signatures, are idempotent, and confirm the amount server-side before crediting an order.
- Payment secrets are never logged and never sent to the client.
