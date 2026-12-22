# Fadiva

Online ordering for **Fadiva — Supermarket & Café**: a supermarket, a café and a restaurant under one brand, with one cart, guest checkout, online payment or WhatsApp ordering, and a dashboard for staff.

Next.js 15 · React 19 · TypeScript · Tailwind · PostgreSQL · Prisma 6 · Auth.js

> **Taking over?** Read [docs/HANDOVER.md](docs/HANDOVER.md). **Launching?** Read [docs/PRODUCTION_READINESS.md](docs/PRODUCTION_READINESS.md), then [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

**Status:** complete and tested with simulated payments. Not deployed. OPay and Monnify still have to be proven against their real sandboxes before any live payment.

## Run it on your computer

You need Node.js 20 or newer and PostgreSQL 14 or newer.

```bash
docker run --name fadiva-pg -e POSTGRES_USER=fadiva -e POSTGRES_PASSWORD=fadiva \
  -e POSTGRES_DB=fadiva -p 5432:5432 -d postgres:16      # or your own Postgres

npm ci
cp .env.example .env
npm run prisma:deploy     # create the tables
npm run db:seed           # placeholder products and two local accounts
npm run dev               # http://localhost:3000
```

Staff sign in at `/login`. Local accounts only:

| Email | Password | Access |
|---|---|---|
| `admin@fadiva.example` | `ChangeMe!Admin1` | Everything |
| `stock@fadiva.example` | `ChangeMe!Staff1` | Supermarket |

The seed refuses any database that is not on your computer, so these can never reach production. There, use `npm run admin:create -- owner@example.com`.

## Commands

| Command | |
|---|---|
| `npm run dev` · `build` · `start` | Run it. Never build while `dev` is running |
| `npm run check` | Typecheck, lint, unit and integration tests |
| `npm run test:e2e` | Browser tests on phone and desktop sizes |
| `npm run smoke:payment` | The payment steps, with simulated providers |
| `npm run prisma:migrate` · `prisma:deploy` · `prisma:studio` | Change, apply, browse the database |
| `npm run admin:create -- <email>` | One-time administrator link |

## How payment works

1. The server prices the cart from the database and holds the stock.
2. The customer pays on OPay's or Moniepoint's own page.
3. The provider's webhook and the customer's return both make the server **ask the provider** what was paid.
4. Only if the reference, currency and exact amount match does the order become paid, once.

On WhatsApp, an attendant confirms the items and final amount first, then the customer pays the same way. A WhatsApp message never marks an order paid.

Money is stored as whole kobo (₦1 = 100 kobo). Live payments need `PAYMENT_ENV=live`, set in the host's settings and never from the dashboard, and only after the owner has signed off sandbox testing.

## Layout

```
prisma/                 database schema, migrations, local seed
src/lib/                rules with no database: money, totals, statuses, dates, cart
src/server/             orders, stock, payments, messages, storage, dashboard queries
src/app/(storefront)/   shop
src/app/admin/          dashboard
src/app/api/            webhooks, scheduled job, health, uploads, sign-in
src/middleware.ts       security policy and first gate on /admin
tests/  e2e/            unit and integration tests; browser tests
docs/                   everything else
```
