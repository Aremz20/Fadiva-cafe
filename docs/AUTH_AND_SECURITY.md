# Authentication, authorization & security

## Who can log in

**Only staff and admins.** Customers never authenticate (guest checkout). `User` rows are created by the seed, by accepting a staff invite, or (dormant) by the Google callback.

## Mechanics

- **Auth.js v5 beta (`next-auth@5.0.0-beta.25`), JWT sessions, no database adapter.** (`@auth/prisma-adapter` is installed but unused; `Account/Session/VerificationToken` tables are unused.)
- Config is split for the edge: `src/auth.config.ts` (adapter-free: pages, `authorized`, `jwt`, `session` callbacks) is used by `middleware.ts`; `src/auth.ts` adds the **Credentials** provider (Zod-validated email/password, `bcrypt.compare`) and an optional **Google** provider (only if both `AUTH_GOOGLE_*` are set; its `signIn` callback upserts a `CUSTOMER` user — inert, and a `CUSTOMER` can't enter `/admin`).
- Passwords: bcryptjs cost **12**. No password-reset flow, no email verification, no 2FA.
- JWT carries `id`, `role`, `sectionScopes`. The `jwt()` callback **re-reads role/scopes from the DB on every call** (so role changes apply without re-login — but it is one extra query per session read).
- `AUTH_SECRET` (≥16 chars) signs sessions. On a hosted deploy Auth.js may also require `AUTH_URL`/`AUTH_TRUST_HOST` depending on the host — not configured or tested; check the Auth.js v5 deployment notes.

## Authorization model

| Role | Access |
|---|---|
| `ADMIN` | Everything, all sections; `/admin/staff`, `/admin/settings` |
| `STAFF` | `/admin` except staff/settings. **Section scoping (`sectionScopes`) is enforced only for catalog, bulk prices and inventory.** Orders, payments, customers, reports and the CSV export show **all sections** to any staff member. |
| `CUSTOMER` | No access (exists only as "not staff") |

Enforcement is layered: (1) edge middleware `authorized()` for `/admin/*`; (2) `requireStaff()` in `src/app/admin/layout.tsx`; (3) `requireAdmin()` on staff/settings pages **and** their actions; (4) `canManageSection()` in catalog/inventory actions and pages; (5) the CSV route re-checks the session. Always authorise **inside server actions** — middleware does not protect them by itself.

Helper API (`src/lib/auth-helpers.ts`): `getCurrentUser`, `requireStaff`, `requireAdmin`, `canManageSection`, `manageableSections`.

## Security controls in place

| Control | Where |
|---|---|
| Server-side re-pricing; client prices ignored | `src/server/orders.ts` |
| Zod validation of all action inputs | each `actions.ts`, `src/lib/checkout-schema.ts` |
| Payment: server-to-server verify + amount match before crediting; HMAC webhook signatures (`timingSafeEqual`); idempotent events; conditional order transition | `src/server/payments/*` |
| Raw payment payloads stored for audit; secrets never logged/sent to client (`server-only`) | `PaymentTransaction`, `src/env.ts` |
| Rate limits (per IP, in-memory): login 8/10 min, checkout 12/5 min, payment-start 20/5 min | `src/lib/rate-limit.ts` |
| Edge gate on `/admin`; role refresh from DB | `middleware.ts`, `src/auth.ts` |
| `.env` git-ignored; env validated at boot (fails fast) | `.gitignore`, `src/env.ts` |
| Audit log of sensitive admin changes | `AuditLog` |
| `poweredByHeader: false` | `next.config.mjs` |

CSRF: Server Actions use Next's built-in same-origin protection (Origin/Host check); there are no cookie-authenticated JSON endpoints besides Auth.js.

## Known gaps (details + priorities in [KNOWN_ISSUES.md](KNOWN_ISSUES.md))

- **P0:** `PAYMENTS_MOCK` has no production guard → with `PAYMENT_ENV=sandbox` a stray `PAYMENTS_MOCK=1` lets anyone mark orders paid.
- **P1:** order confirmation page exposes name/email/phone/address to anyone who guesses an order number (sequential, 4 digits/day); `/track` is properly email-gated but `/checkout/confirmation/*` is not.
- **P1:** webhook processing failures are not retryable (see architecture §4).
- **P1:** rate limiter is per-instance memory → ineffective on serverless; trusts `x-forwarded-for` blindly; `/join` (invite token) has no rate limit.
- **P2:** well-known seed passwords in README/seed defaults; no password reset/2FA; no security headers/CSP configured; no account lockout; staff can see all sections' orders/revenue; `AuditLog` has no viewer.
- Dependencies: `next-auth` is a **beta** release; run `npm audit` and pin/upgrade deliberately (not done).
