# Environment variables

Validated at import time by [`src/env.ts`](../src/env.ts) (Zod). **Any invalid/missing required var throws at boot** with the offending field names. Template: [`.env.example`](../.env.example). Never commit `.env`.

Tests use deterministic fake values from `tests/helpers/env.ts`, not your `.env`.

## Core

| Var | Req? | Default | Purpose / gotchas |
|---|---|---|---|
| `NEXT_PUBLIC_APP_URL` | **Required** (must be a URL) | – | Public origin. Builds payment return URL (`/checkout/return`), OPay `callbackUrl`, mock checkout URL, invite links, `metadataBase`. Must match the real domain in prod or payments/redirects break. |
| `NODE_ENV` | optional | `development` | Set by Next. |
| `DATABASE_URL` | **Required** | – | Postgres connection (pooled URL on serverless). |
| `DIRECT_DATABASE_URL` | **Required by Prisma** (`directUrl`) | – | Non-pooled URL for `prisma migrate`. Zod marks it optional but `prisma validate/migrate` fail without it. Set equal to `DATABASE_URL` if you have no pooler. |
| `AUTH_SECRET` | **Required**, ≥16 chars | – | Signs JWT sessions. `openssl rand -base64 32`. |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | optional | `''` | Enables dormant Google provider only if **both** set. Not surfaced in UI. |

## Payments

| Var | Req? | Default | Purpose / gotchas |
|---|---|---|---|
| `PAYMENT_ENV` | **Required in practice** | `sandbox` | `sandbox` \| `live`. Selects base URLs and `PaymentTransaction.environment`. **Live only after owner sign-off.** |
| `PAYMENTS_MOCK` | optional | `'0'` | **Only `'0'` or `'1'` accepted** (anything else fails validation). `1` ⇒ simulated checkout (also forced off when `PAYMENT_ENV=live`). ⚠️ Must be `0` outside local dev — no other guard exists. |
| `OPAY_MERCHANT_ID`, `OPAY_PUBLIC_KEY`, `OPAY_PRIVATE_KEY` | Required to enable OPay (unless mock) | `''` | `isConfigured()` needs all three. Private key signs/verifies HMACs. |
| `OPAY_BASE_URL_SANDBOX` / `_LIVE` | optional | `https://sandboxapi.opaycheckout.com` / `https://liveapi.opaycheckout.com` | |
| `OPAY_WEBHOOK_SECRET` | optional | `''` | **Unused by code.** |
| `MONNIFY_API_KEY`, `MONNIFY_SECRET_KEY`, `MONNIFY_CONTRACT_CODE` | Required to enable Moniepoint (unless mock) | `''` | All three needed. Secret key also signs webhooks. |
| `MONNIFY_BASE_URL_SANDBOX` / `_LIVE` | optional | `https://sandbox.monnify.com` / `https://api.monnify.com` | |
| `MONNIFY_WEBHOOK_SECRET` | optional | `''` | **Unused by code.** |

The payment picker shows only providers whose `isConfigured()` is true (both when mocked). With neither configured the payment page shows an error.

## Notifications

| Var | Req? | Default | Notes |
|---|---|---|---|
| `NOTIFICATIONS_EMAIL_DRIVER` | optional | `console` | `console` \| `resend` (**stub, throws; error swallowed**) |
| `NOTIFICATIONS_SMS_DRIVER` | optional | `console` | `console` \| `termii` (**stub**) |
| `RESEND_API_KEY`, `RESEND_FROM` | optional | `''`, `Fadiva <orders@fadiva.example>` | for the future Resend driver |
| `TERMII_API_KEY`, `TERMII_SENDER_ID` | optional | `''`, `Fadiva` | for the future Termii driver |

## Storage / misc

| Var | Req? | Default | Notes |
|---|---|---|---|
| `STORAGE_DRIVER` | optional | `local` | `s3` is not implemented (falls back to local). Unused by any UI. |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | optional | `''` | Reserved. |
| `S3_PUBLIC_HOST` | optional | `''` | If set, added to `next/image` `remotePatterns` (read directly from `process.env` in `next.config.mjs`). |
| `RATELIMIT_REDIS_URL`, `RATELIMIT_REDIS_TOKEN` | optional | `''` | **Reserved — nothing reads them.** Limiter is in-memory. |
| `SEED_ADMIN_PASSWORD`, `SEED_STAFF_PASSWORD` | optional | defaults in `prisma/seed.ts` | Read via `process.env` directly (not `env.ts`). Always set for shared DBs. |

## Profiles

- **Local dev:** `.env` with local Postgres URLs, any 16+ char `AUTH_SECRET`, `PAYMENT_ENV=sandbox`, `PAYMENTS_MOCK=1`, console notifications.
- **Staging:** real sandbox creds, `PAYMENT_ENV=sandbox`, `PAYMENTS_MOCK=0`, deployed webhook URLs registered in both dashboards.
- **Production:** live creds, `PAYMENT_ENV=live`, `PAYMENTS_MOCK=0`, strong unique `AUTH_SECRET`, real `NEXT_PUBLIC_APP_URL`, real notification drivers (once implemented), shared rate limiter (once implemented).

## Adding a variable

Add it to `src/env.ts` schema **and** `.env.example` (with a `[REQUIRED]/[OPTIONAL]` tag) **and** this table (and `tests/helpers/env.ts` if tests need it).
