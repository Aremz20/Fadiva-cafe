# Deployment

Target: **Vercel** (app), **Prisma Postgres** (database), **Cloudflare R2** (photos), **Resend** (email), **Termii** (text messages, optional), **Sentry** (error reports, optional), **Namecheap** (domain). Accounts are the owner's to open.

**Test site, December 2026:** https://fadiva-cafe.vercel.app, project `fadiva-cafe` on the developer's free Vercel account, with a free Prisma Postgres database in Frankfurt. Its build command applies migrations first: `DIRECT_DATABASE_URL="$DATABASE_URL" npx prisma migrate deploy && npm run build`. Use separate steps in production, as below. When the project moves to the company's Vercel, the database does not move with it, so create a new one there and replace every secret.

Deploy twice: first **staging** with sandbox payments, then **production**. Use a separate database for each.

## 1. Accounts and settings

| Service | Do this |
|---|---|
| **Prisma Postgres** | Create a database near your Vercel region. Under Connect, copy the **direct** string (host `db.prisma.io`), then switch on Connection pooling and copy the **pooled** one (host `pooled.db.prisma.io`) |
| **Vercel** | Pro plan: the free plan is for non-commercial use only. Import the GitHub repo. Framework: Next.js. Build command `npm run build`. Set the function region close to the database |
| **Cloudflare R2** | Create a bucket. Connect a public subdomain such as `images.<domain>`. Create an API token with read and write on that bucket only |
| **Resend** | Verify the domain (adds DNS records), then create a sending-only API key |
| **Termii** | Register the sender ID "Fadiva". Approval can take days, so start early |
| **Sentry** | Create a Next.js project and copy its DSN |

Set the variables in Vercel from the table in [ENVIRONMENT_VARIABLES.md](ENVIRONMENT_VARIABLES.md). The app **refuses to build or start** if something is unsafe, and lists every problem in the log. Give Vercel's Preview environment its own database and sandbox keys, never production's.

## 2. Database

From your own computer, with the target's connection strings:

```bash
export DATABASE_URL='<direct string>' DIRECT_DATABASE_URL='<direct string>'
npm run prisma:deploy
```

Run this **before** the new version goes live. The migrations only add things, so the old version keeps working while you do it.

**Never run `npm run db:seed` on staging or production.** It refuses any database that is not local. Shops start empty and are filled in from the dashboard.

## 3. First administrator

```bash
export NEXT_PUBLIC_APP_URL='https://<domain>'
npm run admin:create -- owner@example.com
```

It prints a link that works once, for 7 days. The owner opens it and chooses their own password. The same command is the way back in if every administrator is locked out.

## 4. Domain (Namecheap)

Add the domain in Vercel → Settings → Domains, then create the records Vercel shows you under Namecheap → Advanced DNS (usually an A record for `@` and a CNAME for `www`). Add Resend's and Cloudflare's records there too. HTTPS is automatic. Then set `NEXT_PUBLIC_APP_URL` to the final address and redeploy.

## 5. Payment webhooks

| Provider | Address | How |
|---|---|---|
| OPay | `https://<domain>/api/payments/opay/webhook` | Sent with every payment. Also set it in the dashboard if OPay asks |
| Monnify | `https://<domain>/api/payments/monnify/webhook` | **Register it by hand** in the Monnify dashboard, for sandbox and again for live |

## 6. Scheduled checks

`vercel.json` calls `/api/cron/maintenance` every 15 minutes. It re-checks unfinished payments, releases stock held by unpaid orders and clears old records. Set `CRON_SECRET` or the endpoint stays shut. If a run is missed, ordinary visits trigger the same work.

After deploying, open Vercel → Observability → Schedules and check that "maintenance" is listed and its first run succeeded.

## 7. Smoke checklist

Run it on staging, and again on production after every release.

- [ ] `https://<domain>/api/health` answers `{"ok":true}`
- [ ] Admin → Settings → "What's connected" shows no surprises. Online payment says "in test mode" until sign-off
- [ ] Home, each section, a product, cart and the policy pages open on a phone
- [ ] Upload a product photo; it appears in the shop
- [ ] Place a pickup order and a delivery order; pay with each provider
- [ ] The order says "Order confirmed", appears in Admin → Orders, and the email arrives
- [ ] The amounts in Admin → Payments match the provider's dashboard to the kobo
- [ ] Cancel a payment midway; the order still says "Waiting for payment"
- [ ] Order on WhatsApp; the message opens in the right chat. Confirm it in Admin; the customer can then pay
- [ ] Move an order through to Completed
- [ ] `/checkout/mock/opay/anything` gives "Not found"

## 8. Going live with real payments

> **Only after the owner has signed off the sandbox results in writing.**

1. Put the live keys in Vercel's **Production** environment only. Set `PAYMENT_ENV=live`. Remove `PAYMENTS_MOCK`.
2. Register the live Monnify webhook.
3. Redeploy. Settings must say "taking real money".
4. Make one small real payment with each provider. Check the amounts, then refund both from the provider's dashboard and record the refunds on the orders.
5. Open to customers. Check the red "needs attention" notice on the dashboard several times a day for the first week.

## Rollback

| Problem | Do this |
|---|---|
| Bad release | Vercel → Deployments → the last good one → Promote. Takes about a minute. The database needs no change: the older version ignores the added columns |
| Payments misbehaving | Clear that provider's keys in Vercel and redeploy. Its button disappears; WhatsApp ordering keeps working |
| WhatsApp misbehaving | Admin → Settings → untick "Let customers order on WhatsApp". Immediate |
| Bad data | Restore a backup to a **new** database, compare, then repair. Never restore over a live one: orders placed since would be lost |

Do not roll back past the `production_hardening` migration once orders have been taken. The code before it exposed customer orders to the public (see [AUTH_AND_SECURITY.md](AUTH_AND_SECURITY.md)).

## Backups

- Check what automatic backups your Prisma Postgres plan includes, and how far back they go.
- Take your own weekly copy as well, stored somewhere else and encrypted, since it holds customer details:
  `pg_dump --format=custom --no-owner "$DIRECT_DATABASE_URL" > fadiva-$(date +%F).dump`
- Once before launch, and every few months, restore one into an empty database and open the app on it. A backup nobody has restored is a guess.

## Monitoring

| Watch | How |
|---|---|
| Is the site up? | An uptime monitor on `/api/health` every few minutes |
| Errors | Sentry. Customer details are stripped before anything is sent |
| Payments needing a person | The red "needs attention" notice on the dashboard, which links to the orders |
| Stuck webhooks | `stuckWebhooks` in the scheduled run's result should be 0 |
| Emails failing | The "Messages" panel on each order shows every message and its result |
