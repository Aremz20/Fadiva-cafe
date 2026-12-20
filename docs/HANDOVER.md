# Fadiva — handover

This repository is self-contained: with it, a new developer or Claude account can understand, run, debug and finish Fadiva **without** the original Claude session or the original computer. This page tells you what you have, what you don't, and what to do first.

## 1. State of the project in one paragraph

Fadiva is a **feature-complete v1** of an online ordering site + admin dashboard for a Nigerian supermarket/café/restaurant brand. It runs end-to-end locally (browse → mixed cart → guest checkout → delivery/pickup → pay → confirmation → admin fulfilment) **using a simulated payment provider**. It has **never been deployed**, never talked to real OPay/Monnify servers, never sent a real email/SMS, and contains **placeholder catalog data**. Typecheck is clean and 31/31 unit tests pass (re-verified during handover). The payment-pipeline smoke test (`npm run smoke:payment`) last passed at the end of the build on 2026-08-30; it was **not** re-run during handover because it deletes all `PaymentWebhookEvent`/`AuditLog` rows in the target DB — re-run it yourself on a disposable local DB. Remaining work is mostly *integration, content and deployment* — see [ROADMAP.md](ROADMAP.md).

## 2. What is real vs. unverified

| Area | Status |
|---|---|
| Storefront, cart, checkout, order creation, `/track` | ✅ Built and exercised in a browser |
| Server-side re-pricing, totals, packaging/delivery fee logic | ✅ Built, unit-tested |
| Payment orchestration (webhook ingest, idempotency, verify, amount check, stock drawdown) | ✅ Built; verified by `npm run smoke:payment` **against the mock provider only** |
| **OPay / Monnify HTTP clients** (`opay.ts`, `monnify.ts`) | ⚠️ **Written from provider docs; NEVER run against a real sandbox.** Endpoint paths, headers, signatures and payload shapes must be verified. |
| Admin dashboard (orders, catalog, inventory, payments, reports, staff, settings, customers) | ✅ Built and click-tested as admin and as a section-scoped staff user |
| Customer notifications (email/SMS) | ❌ Console logging only; real drivers are stubs that throw |
| Image upload / S3 storage | ❌ Interface only; no upload UI/route |
| Deployment config (Vercel/Docker/CI) | ❌ None exists |
| Real catalog (café "Delight Menu", supermarket SKUs), real pickup address/hours | ❌ Placeholder seed data |
| Legal pages (privacy/terms) | ❌ Not built |

## 3. Things that live OUTSIDE git (you must obtain/recreate them)

| Item | Notes |
|---|---|
| `.env` values | Never committed. Recreate from `.env.example`. The original `.env` contains only placeholder/dev values (no real secrets). |
| **Real OPay & Monnify credentials** (sandbox and live) | The owner holds live merchant accounts. **Nothing real is in the repo.** Obtain from the owner/provider dashboards. |
| Production database | Doesn't exist yet. Namecheap has no managed Postgres → use a VPS Postgres or Neon (see [DEPLOYMENT.md](DEPLOYMENT.md)). |
| Domain / DNS / hosting accounts | Owner said: Namecheap (domain) + Vercel (app). |
| Real catalog data, product photos, pickup location/hours, support phone/email | Owner to supply (the "Delight Menu" prices were promised but never delivered). |
| Local DB contents | Dev data only; recreate with `npm run db:seed`. |
| Claude memory | Copied to [claude-memory/](claude-memory/). |

## 4. First-day checklist

```bash
git clone <repo> && cd <repo>
cp .env.example .env            # fill DATABASE_URL, DIRECT_DATABASE_URL, AUTH_SECRET; set PAYMENTS_MOCK=1
npm install                     # if Prisma engines/esbuild are missing: npm approve-scripts
createdb / start Postgres       # see docs/DEVELOPMENT.md (role needs CREATEDB)
npm run prisma:migrate          # applies prisma/migrations
npm run db:seed
npm run dev                     # http://localhost:3000
npm run typecheck && npm test && npm run smoke:payment   # all green = healthy
```

Then: read [KNOWN_ISSUES.md](KNOWN_ISSUES.md) (**especially the P0s**), then [ROADMAP.md](ROADMAP.md).

Seeded logins (local only — **change before seeding any shared DB**): `admin@fadiva.example` / `ChangeMe!Admin1` (ADMIN) and `stock@fadiva.example` / `ChangeMe!Staff1` (STAFF, Supermarket only). Override via `SEED_ADMIN_PASSWORD` / `SEED_STAFF_PASSWORD`.

## 5. The owner's standing decisions (do not re-litigate)

- **No customer accounts** — guests give name/email/phone; look up orders at `/track`. Auth is staff-only.
- **Flat delivery fee** (default ₦1,500) and **flat packaging fee** (default ₦200, food orders only). Delivery zones were deferred.
- **Payments:** OPay + Moniepoint (Monnify), two selectable methods. Sandbox/mocked first; **live only after the owner signs off sandbox testing**, then a small real transaction.
- **Hosting:** Namecheap (domain) + Vercel; Postgres provider undecided.
- **Images:** generated SVG illustrations for now; real photos can replace them per product via `imageUrl`.
- Brand: charcoal + gold `#c9973a`, serif display + sans body, gold cart+fork logo; "prices are subject to change" notice at checkout.

Full rationale in [DECISIONS.md](DECISIONS.md).

## 6. Repo & environment facts

- One repo, one branch (`main`), 13 commits at handover (one per build step), no remote configured at the time of writing, no tags.
- No Dockerfile, no CI, no `vercel.json`.
- Originally developed at `/Users/aremufaysal/Fadiva Website` (path contains a space) on macOS, Node 26 / npm 11 (engines say `>=20`), Next 15.5, Prisma 6.19, React 19.
- Claude assets in the repo: `CLAUDE.md`, `.claude/launch.json` (dev-server preview config), `.claude/commands/verify.md` (added at handover). There were **no** custom agents, skills, hooks or MCP configs to preserve — see [AI_DEVELOPMENT.md](AI_DEVELOPMENT.md).
