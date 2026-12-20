# Deployment

**Status: not deployed anywhere.** There is no `vercel.json`, Dockerfile, CI workflow, or IaC. The owner's stated targets: **Vercel** for the app, **Namecheap** for the domain, and a Postgres host still to be chosen (Namecheap has **no managed Postgres**: use a Postgres on a Namecheap VPS, or a managed provider such as Neon — the app only needs a connection string).

## Build facts

- `npm run build` = `prisma generate && next build` (lint + typecheck run inside `next build`; errors fail the build).
- Needs internet at build time (Google Fonts via `next/font`).
- All DB-backed pages are dynamic; nothing is statically generated except `/cart` and `/_not-found`.
- Webhook route runs on the **Node** runtime (raw body needed for HMAC). Keep it that way.
- Run migrations separately: `npm run prisma:deploy` (**not** part of `build`). Use a *direct* (non-pooled) URL for migrations via `DIRECT_DATABASE_URL`, a *pooled* URL for `DATABASE_URL` on serverless.

## Suggested path: Vercel + Neon (or VPS Postgres)

1. Create the Postgres DB; capture pooled + direct URLs (`?sslmode=require`).
2. Create the Vercel project from the GitHub repo (Framework: Next.js).
3. Set environment variables (see [ENVIRONMENT.md](ENVIRONMENT.md)): `NEXT_PUBLIC_APP_URL` (final https domain), `DATABASE_URL`, `DIRECT_DATABASE_URL`, `AUTH_SECRET` (new), `PAYMENT_ENV=sandbox`, `PAYMENTS_MOCK=0`, provider **sandbox** credentials, `SEED_*` passwords. Also confirm whether Auth.js needs `AUTH_URL`/`AUTH_TRUST_HOST` on your host.
4. Apply schema: `DIRECT_DATABASE_URL=… npm run prisma:deploy`.
5. Create the first admin **without the well-known default password** — run the seed locally against the prod URL *with `SEED_ADMIN_PASSWORD` set* (it also inserts 23 placeholder products — delete/replace them), or insert an admin user manually (bcrypt cost 12). Then **delete/disable `stock@fadiva.example`** or give it a strong password.
6. Point the domain (Namecheap DNS) at Vercel per Vercel's instructions; ensure HTTPS.
7. Register webhook URLs in the provider dashboards (below).
8. Smoke-test the sandbox payment flow end-to-end on the deployed URL.

### Must fix/decide before this works well on Vercel

| Item | Why |
|---|---|
| **Timezone** | Vercel functions run in UTC. Pickup slots, "Today" labels, order-number date and dashboard "today" use server-local time → off by 1 h vs Lagos (WAT, UTC+1). Needs explicit `Africa/Lagos` handling in code (do not rely on `TZ`). KNOWN_ISSUES P1. |
| **Rate limiter** | In-memory per instance; each serverless instance has its own counters. Implement the Redis/Upstash store. |
| **Image uploads** | Filesystem is read-only/ephemeral; implement S3-compatible storage + an upload UI before relying on photos. |
| **Webhook retry gap & reconciliation** | See KNOWN_ISSUES P1 — fix before taking real money. |
| **Prisma on serverless** | Use the pooled connection string; consider `connection_limit=1` for Neon pooler. |
| **Notifications** | Implement Resend/Termii or customers get nothing. |
| **Mock guard** | Add a hard fail if `PAYMENTS_MOCK=1` and `NODE_ENV=production`. |

## Payment webhooks

| Provider | URL to register | Notes |
|---|---|---|
| OPay | sent per-transaction as `callbackUrl` = `${NEXT_PUBLIC_APP_URL}/api/payments/opay/webhook` (also check the merchant dashboard for a global callback setting) | verify signature scheme |
| Monnify | **register manually** in the Monnify dashboard: `https://<domain>/api/payments/monnify/webhook` (`/moniepoint/webhook` is an alias) | not sent per transaction |

Return URL for both: `https://<domain>/checkout/return?ref=<reference>`.

## Sandbox → LIVE checklist

> **Owner sign-off required. Live OPay and Monnify merchant accounts already exist. Do not set live credentials or `PAYMENT_ENV=live` anywhere (including your local `.env`) until the owner approves.**

1. Obtain sandbox credentials for both providers; set them with `PAYMENTS_MOCK=0`, `PAYMENT_ENV=sandbox`.
2. Verify against the providers' **current** docs: endpoints, headers, amount units, signature algorithms/serialisation (see [INTEGRATIONS.md](INTEGRATIONS.md) risk lists). Fix `opay.ts`/`monnify.ts` accordingly; add fixture-based tests.
3. Run real sandbox payments through each provider: success, failure, abandoned, **underpayment/altered amount**, duplicate webhook delivery, webhook arriving before/after the browser return. Confirm `/admin/payments` and the CSV match the provider dashboards to the kobo.
4. Fix KNOWN_ISSUES P0/P1 payment items; deploy to staging; repeat on staging URL.
5. Owner signs off sandbox results.
6. Set live credentials in the host (never in git), `PAYMENT_ENV=live`, `PAYMENTS_MOCK` unset; register **live** webhook URLs; redeploy. `/admin/settings` must show **LIVE**.
7. Make one small real purchase through each provider; confirm order → `RECEIVED`, ledger row `LIVE`, provider dashboard matches; refund it from the provider dashboard (then flag it in `/admin/orders/<n>`).
8. Announce launch; watch webhook logs and `/admin/payments` closely for the first days.

## Operations to set up (nothing exists yet)

Backups (Postgres PITR/daily dumps) · error monitoring (e.g. Sentry) · uptime check on `/` and a webhook health endpoint · log drains · CI (typecheck/test/lint/build) · dependency updates + `npm audit` · a documented rollback (Vercel promote previous deployment; migrations are forward-only — write down-migrations by hand if needed).
