# Sign-in, permissions and security

## Who signs in

Only staff and administrators, at `/login`. Customers never do.

- Accounts start from a one-time link (invite, password reset, or `npm run admin:create`). Links last 7 days, work once, and only a hash is stored.
- Passwords: 10 or more characters, common ones refused, bcrypt cost 12.
- Sessions last 12 hours. Every request re-reads the person's role from the database. Changing a password, role or access raises `sessionVersion`, which ends their other sessions at once.

## Permissions

| | Administrator | Staff |
|---|---|---|
| Catalogue, stock, bulk prices | All | Their sections |
| See an order | All | If at least one item is theirs. They see only their items and their share of the money |
| Move an order along | All | Only if **every** item is theirs |
| Payments | All | Only for orders that are entirely theirs |
| Customers, reports, dashboard, downloads | All | Only sales from their sections |
| Refunds, bank transfers, staff, settings | Yes | No |

**Check inside every page, action and route.** `getStaffUser()`, `requireStaff()`, `requireAdmin()` and `canManageSection()` are in `src/lib/auth-helpers.ts`; order rules are in `src/server/admin/access.ts`. A check in `layout.tsx` is not enough: Next.js can send a page without running its layout. That exposed every order in the original code, and `e2e/admin.spec.ts` guards against it.

`src/middleware.ts` is a first gate only. **It must stay in `src/`.** In the project root Next.js ignores it without a warning.

## Customer privacy

- Orders open at `/order/<token>`, a random 256-bit link. Order numbers open nothing.
- `/track` needs the order number and the exact email, limits guesses, and answers the same way whether or not the order exists.
- Order pages are never cached, indexed, or sent to other sites as a referrer.
- WhatsApp messages carry the order number, items and estimated total only.
- Sentry events are stripped of tokens, emails and request bodies.

## Payments

- An order becomes paid only in `applyVerifiedPayment()`, after the provider's own answer matches the reference, currency and exact amount.
- Browser returns and webhooks are only prompts to go and ask.
- Webhooks: signature checked before anything is stored, processed once, retried until they succeed.
- Mock payments cannot run in production: `src/env.ts` refuses to start, and the mock page and its action check again.

## Limits on repeated requests

Counted in Postgres, so they hold across servers. Addresses and emails are stored only as keyed hashes. If counting fails, the request is refused.

| Action | Limit |
|---|---|
| Sign in | 8 per email, 40 per address, every 15 minutes |
| Checkout | 40 per address, every 10 minutes |
| Start a payment | 12 per order, 60 per address, every 10 minutes |
| Track an order | 8 per order, 30 per address, every 10 minutes |
| Use an invite link | 20 per address, every 15 minutes |
| Upload a photo | 60 per person, every 10 minutes |

Limits per address are generous on purpose: many Nigerian mobile customers share one.

## Headers

Every page has a Content-Security-Policy with a fresh nonce (`src/lib/csp.ts`), no framing, no content sniffing, HSTS and a restrictive permissions policy. Adding an outside script, image host or font means changing the policy.

## Uploads

Signed-in staff for that section only, JPEG, PNG or WebP judged by content rather than name, 4 MB at most. Larger phone photos are shrunk in the browser first (`src/lib/shrink-image.ts`). Every image is re-encoded, which strips location data and anything hidden inside.

## Secrets

Only in `.env` (ignored by git) or Vercel. If one leaks, replace it at the provider first, then in Vercel, then redeploy. Replacing `AUTH_SECRET` signs everyone out.
