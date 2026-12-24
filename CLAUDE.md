# CLAUDE.md — Fadiva

Instructions for any Claude (or other AI/human developer) working in this repository. Read this first, then `docs/HANDOVER.md`. Last checked against the code in December 2026; if the code and this file disagree, trust the code and fix the doc.

## What Fadiva is

A Nigerian business that runs **Fadiva Supermarket and Fadiva's Delight (a library café, bakery and restaurant)**. This repo is its **online ordering website + admin dashboard**:

- Customers browse four sections (supermarket, café, bakery, restaurant), fill **one mixed cart**, check out **as a guest (email only — no accounts)** for **delivery or pickup**, and pay with **OPay** or **Moniepoint (Monnify)**, or send the order on **WhatsApp**, where an attendant confirms it before they pay.
- Staff/admins use a role-gated `/admin` to manage orders, catalog, stock, payments reconciliation, reports, staff and settings.
- Currency is **Naira (₦)**. Brand: white, black and yellow (`#fdd001`), after their flyers; Nunito Sans headings, Inter body. The logo in the code is a stand-in until they send the official files.

Stage: **hardened and tested on a local stack with simulated payments; a TEST deployment runs at fadiva-cafe.vercel.app; NOT live.** Monnify transfers and cards have been proven on its real sandbox; USSD, a finished refund and all of OPay have not. OPay is not used at launch (no keys set). See `docs/PRODUCTION_READINESS.md` and `docs/KNOWN_ISSUES.md`.

## Stack

Next.js 15 (App Router, RSC + Server Actions) · React 19 · TypeScript (strict, `noUncheckedIndexedAccess`) · Tailwind 3 · PostgreSQL + Prisma 6 · Auth.js v5 beta (JWT, credentials) · Zod · Zustand (cart) · Recharts · Vitest · Playwright. Local DB: Homebrew `postgresql@16`.

## Commands

```bash
npm run dev                # http://localhost:3000
npm run typecheck          # tsc --noEmit        (must be clean)
npm test                   # vitest: unit + integration (needs TEST_DATABASE_URL, name ending _test)
npm run check              # typecheck + lint + test
npm run test:e2e           # browser journeys, phone + desktop (stop dev first)
npm run build              # prisma generate && next build
npm run lint
npm run prisma:migrate     # prisma migrate dev  (needs CREATEDB role for shadow DB)
npm run db:seed            # LOCAL ONLY: placeholder catalog + admin/staff users + pickup location
npm run admin:create -- x@y.z   # one-time admin link; the only way to make the first admin in production
npm run smoke:payment      # END-TO-END payment pipeline vs your local DB (OPay+Monnify+tamper+idempotency). Needs PAYMENTS_MOCK=1.
npm run seed:demo-orders   # adds 3 paid demo orders (needs PAYMENTS_MOCK=1)
```

`/verify` (Claude slash command in `.claude/commands/verify.md`) runs typecheck + lint + tests + smoke.

## Layout (see `docs/SYSTEM_ARCHITECTURE.md`)

```
prisma/schema.prisma, migrations/, seed.ts      data model
src/middleware.ts CSP + first gate on /admin (must stay in src/, see Gotchas)
src/lib/          PURE, tested: money, order-total, order-status, business-time, whatsapp, cart-store, checkout-schema, csp
src/server/       server-only: payments/, orders, order-lifecycle, stock, maintenance, rate-limit, notifications/, storage/, admin/*
src/app/(storefront)/   public site + checkout + /order/<token> + /track + policies + /login + /join
src/app/admin/    role-gated dashboard (each folder = page + actions.ts)
src/app/api/      auth, payment webhooks, cron/maintenance, health, admin/uploads
src/components/   ui/, brand/, catalog/, cart/, checkout/, site/, admin/
tests/unit, tests/integration (vitest)   e2e/ (playwright)   scripts/  smoke, demo seed, admin:create
```

## Non-negotiable invariants (do not change without the owner's approval)

1. **Money is integer kobo everywhere** (₦1 = 100 kobo). Convert only at edges (`src/lib/money.ts`); Monnify uses Naira and is converted inside `monnify.ts` only. Never use floats for money.
2. **The server re-prices every order from the DB.** Client-sent prices are ignored (`src/server/orders.ts`). Totals come only from the pure `calculateOrderTotal()` (`src/lib/order-total.ts`).
3. **An order becomes paid ONLY via** provider `verify()` (server-to-server) **+ amount match** inside `confirmPaymentByReference()` (`src/server/payments/service.ts`) — never from a browser redirect or an unverified webhook body. `applyVerifiedPayment()` (`src/server/order-lifecycle.ts`) is the only code that sets RECEIVED. Keep it idempotent (row lock; `PaymentWebhookEvent` unique `[provider,eventId]`, done only when `processedAt` is set). The one exception is a bank transfer recorded by an administrator, which is off by default and is the owner's choice to turn on.
4. **`PAYMENT_ENV` is an environment variable on purpose** — live keys must not be switchable from the admin UI. **Never set `PAYMENT_ENV=live` or put live credentials anywhere without the owner's explicit sign-off** (live OPay/Monnify merchant accounts exist). Sandbox first, then a small real transaction.
5. **No customer accounts.** Customers are guests (`Order.guestEmail/guestPhone`); orders open by private link `/order/<token>`; `/track` finds that link from order number + email. Never open an order by its number alone. Auth.js is **staff/admin only**. Do not add customer sign-up/login/`/account` (owner decision).
6. **Never commit secrets.** `.env` is git-ignored; `.env.example` is the template and must be kept in sync with `src/env.ts`.
7. **`PAYMENTS_MOCK` must be `0`/unset outside local dev** (it simulates payment success). `src/env.ts` refuses to build or start in production with it on; keep that guard and its tests.
8. Keep the provider abstraction: checkout/order code talks to `PaymentProvider`, never to OPay/Monnify directly.

## Conventions

- Next 15: `params`/`searchParams` are **Promises** (`await` them). DB-backed pages export `dynamic = 'force-dynamic'`. Mutations are **Server Actions** (`'use server'`, in an `actions.ts` next to the page) validated with **Zod**; authorise with `requireStaff()/requireAdmin()/canManageSection()` from `src/lib/auth-helpers.ts` *inside every action, page and route handler*. A check in `layout.tsx` or middleware is not enough: Next.js can serve a page without its layout, which once exposed every order.
- Forms use `useFormAction` / `ActionForm`, which keep what was typed after an error. Dates and "today" go through `src/lib/business-time.ts` (Africa/Lagos).
- Server-only modules start with `import 'server-only'`. Import alias `@/` → `src/`.
- Styling: Tailwind with semantic tokens (`bg-surface`, `text-foreground`, `bg-brand`, …) backed by CSS vars in `globals.css`. Everything is light; `.theme-ink` makes a black block. `brand` (yellow) is for backgrounds only, never text on white. Use `cn()` for class merging; buttons via `Button`/`buttonClass`.
- Product images: use `ProductImage` (real `imageUrl` photo, else keyword-matched SVG illustration in `components/brand/product-art.tsx`).
- Comments explain *why*. Keep functions small and typed; no `any` without a reason.
- Commit style: short imperative subject + body; this repo's history is one commit per build step.

## Gotchas that have already bitten us

- **Never run `next build` while `next dev` is running** — they share `.next`; the dev server then serves 500s / unstyled pages. Fix: stop dev, `rm -rf .next`, restart.
- **Middleware must be `src/middleware.ts`.** With the app in `src/`, Next.js silently ignores one in the project root. The build output must list "ƒ Middleware".
- A `loading.tsx` above a page makes its `notFound()` answer 200. That is why the section list lives in `[section]/(list)/`.
- Scripts run under `tsx`/node must use `node --conditions=react-server --import tsx …` because the `server-only` package throws outside React Server bundling. Vitest aliases it to a stub (`vitest.config.mts`).
- npm 11 blocks dependency install scripts: approvals live in `package.json#allowScripts` (prisma, esbuild, …); if a fresh install lacks Prisma engines run `npm approve-scripts`.
- The project path contains a **space** (`Fadiva Website`) in the original machine — quote paths in shell commands.
- `prisma migrate dev` needs a DB role with `CREATEDB` (shadow database). `DIRECT_DATABASE_URL` must be set (Prisma `directUrl`) even locally.
- Don't hit `/checkout` etc. expecting data without running `npm run db:seed` first.
- `Account`/`Session`/`VerificationToken`/`Address`/`DeliveryZone`/`User.adminNotes` and several `Settings` columns exist in the schema but are **unused** (see `docs/DATABASE.md`). Don't assume they work.

## How future agents should work

1. Read `docs/HANDOVER.md` → `docs/PRODUCTION_READINESS.md` → `docs/KNOWN_ISSUES.md`. Pick up the next open launch gate unless told otherwise.
2. **Verify before claiming done:** `npm run check`, and for anything touching orders/payments also `npm run smoke:payment` and `npm run test:e2e`. For UI changes, run the dev server and look at it (mobile width first — most traffic is mobile).
3. Prefer small, reviewable changes; don't refactor working code during unrelated work. Add/extend tests for money math and payment logic.
4. Update the relevant doc in `docs/` (and `docs/DECISIONS.md` for any new architectural decision) in the same change.
5. Ask the owner before: going live, touching live credentials, changing pricing/fee rules, adding customer accounts, changing the data model destructively, or deleting data.
6. Don't claim more than `docs/INTEGRATIONS.md` lists as checked on a real sandbox. OPay is unverified and unused; don't add its keys without the owner asking.

## Where things are documented

`docs/README.md` indexes everything: HANDOVER, PRODUCTION_READINESS, DEPLOYMENT, ENVIRONMENT_VARIABLES, KNOWN_ISSUES, ROADMAP, DEVELOPMENT, SYSTEM_ARCHITECTURE, DATABASE, API_AND_ROUTES, INTEGRATIONS, AUTH_AND_SECURITY, TESTING, FEATURES, DECISIONS, PROJECT_OVERVIEW, DEVELOPMENT_HISTORY, AI_DEVELOPMENT.
