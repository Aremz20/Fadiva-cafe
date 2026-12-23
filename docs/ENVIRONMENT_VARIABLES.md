# Environment variables

Checked at start-up by [`src/env.ts`](../src/env.ts). Template: [`.env.example`](../.env.example). Never commit `.env`, and never send keys by chat or email.

**P** = needed in production, **o** = optional, **–** = leave out.

## Core

| Variable | Prod | Notes |
|---|---|---|
| `NEXT_PUBLIC_APP_URL` | P | Public address, `https://` in production. Used in payment returns, webhooks, emails and invite links. Fixed at build time, so redeploy after changing it |
| `DATABASE_URL` | P | Connection string. Must be the pooled one unless `DATABASE_URL_POOLED` is set |
| `DATABASE_URL_POOLED` | o | Set by Vercel's Prisma Postgres add-on, whose `DATABASE_URL` is the direct string. The running site prefers it; without it the add-on runs out of connections with a few visitors |
| `DIRECT_DATABASE_URL` | P | Direct connection string, for migrations |
| `AUTH_SECRET` | P | `openssl rand -base64 32`. Different for each environment. Changing it signs all staff out |
| `CRON_SECRET` | P | `openssl rand -base64 32`. Without it the scheduled checks are off |

## Payments

| Variable | Prod | Notes |
|---|---|---|
| `PAYMENT_ENV` | P | `sandbox` or `live`. **`live` only with the owner's written sign-off** |
| `PAYMENTS_MOCK` | – | `1` simulates payments on your computer. A production build or start with it is refused, whatever `PAYMENT_ENV` says |
| `OPAY_MERCHANT_ID`, `OPAY_PUBLIC_KEY`, `OPAY_PRIVATE_KEY` | P | All three, or the OPay button is hidden |
| `MONNIFY_API_KEY`, `MONNIFY_SECRET_KEY`, `MONNIFY_CONTRACT_CODE` | P | All three, or the Moniepoint button is hidden. A test key with `live`, or a live key with `sandbox`, is refused |
| `OPAY_BASE_URL_*`, `MONNIFY_BASE_URL_*` | o | Only if a provider gives you another address |

## WhatsApp

| Variable | Prod | Notes |
|---|---|---|
| `WHATSAPP_ORDER_NUMBER` | P | Digits with country code, `234…`. **Owner to provide.** Blank hides WhatsApp checkout |

## Email and text messages

| Variable | Prod | Notes |
|---|---|---|
| `NOTIFICATIONS_EMAIL_DRIVER` | P | `resend`. `console` only prints to the log |
| `RESEND_API_KEY`, `RESEND_FROM` | P | The sender's domain must be verified in Resend |
| `NOTIFICATIONS_SMS_DRIVER` | o | `termii` to turn text messages on |
| `TERMII_API_KEY`, `TERMII_SENDER_ID`, `TERMII_CHANNEL`, `TERMII_BASE_URL` | o | `dnd` reaches numbers on Do Not Disturb, and Termii must enable it for your account |

## Product photos

| Variable | Prod | Notes |
|---|---|---|
| `STORAGE_DRIVER` | P | `s3` for Cloudflare R2. `local` cannot save files on Vercel, so uploads are switched off there |
| `S3_ENDPOINT` | P | `https://<account-id>.r2.cloudflarestorage.com` |
| `S3_REGION` | P | `auto` for R2 |
| `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | P | A token limited to this one bucket |
| `S3_PUBLIC_HOST` | P | Host name only, such as `images.example.com`. Fixed at build time |

## Error reports

| Variable | Prod | Notes |
|---|---|---|
| `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN` | o | The same DSN in both. Blank turns Sentry off |

## Development only

| Variable | Notes |
|---|---|
| `SEED_ADMIN_PASSWORD`, `SEED_STAFF_PASSWORD` | Passwords for the local seed accounts |
| `TEST_DATABASE_URL`, `E2E_DATABASE_URL` | Emptied on every test run, so their names must end in `_test` |

## What a production start refuses

Mock payments · a placeholder or short `AUTH_SECRET` · a non-HTTPS address · on Vercel, a localhost address or database · mismatched Monnify keys · `live` on a localhost address · Resend, Termii or R2 switched on without their keys · an example sender address · a short `CRON_SECRET`.

## Adding a variable

Add it to `src/env.ts`, `.env.example` and this page together.
