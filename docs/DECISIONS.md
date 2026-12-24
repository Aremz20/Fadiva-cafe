# Decision log

Format: **decision** — *why* — consequences. "Owner" = a decision made by the business owner (don't reverse without asking); "Eng" = engineering choice (revisit freely with good reason).

## Product decisions (Owner)

| # | Decision | Why / consequences |
|---|---|---|
| P1 | **All three sections (supermarket, café, restaurant) in v1**, one `Product` model, one cart | Owner's brief: support all three from day one, not as a bolt-on. Section-specific fields are nullable columns on `Product`. |
| P2 | **No customer accounts — guest checkout with email only; order lookup at `/track`; reorder from there** | Owner: "no need of user creating an account upon payment — they just need to input their email". Removed `/register`, `/account`, Google login from the storefront; Auth.js is staff-only. Consequence: no saved addresses/history, "customers" in admin are derived from order emails. |
| P3 | *(Superseded by H22)* **Flat delivery fee** (default ₦1,500), no delivery zones | Owner chose "flat delivery fee for now" over supplying a zone list. `DeliveryZone` model left unused. |
| P4 | **Flat packaging fee** (default ₦200), only on orders containing café/restaurant items; "prices are subject to change" notice | From the brief (printed Delight Menu). Both editable in Settings. |
| P5 | **Two payment methods: OPay and Moniepoint (via Monnify)**, selectable, not merged | From the brief. Live merchant accounts exist; **live only after owner signs off sandbox** and a small real transaction succeeds. |
| P6 | **Placeholder credentials/data for now** | Owner had no sandbox keys ready ("placeholders for now"); real Delight Menu prices and supermarket catalog to be supplied later. |
| P7 | **Hosting: Namecheap (domain) + Vercel (app)**; DB provider open | Namecheap has no managed Postgres → VPS Postgres or Neon. |
| P8 | **Generated SVG illustrations** instead of photos; animated CSS/SVG café hero instead of video | Owner picked "Generated SVG art"; no licensed photography available. `imageUrl` overrides per product. |
| P9 | *(Superseded by H27)* Brand: charcoal + gold `#c9973a`, serif display (Cormorant Garamond, small-caps-style letterspacing) + Inter, gold cart+fork logo; admin on a light theme with the same gold | From the brief. |
| P10 | Project folder renamed from `first_ambition_corporate_website` → `Fadiva Website` | Owner didn't want the old name. No code references the old name. |
| P11 | Build and review **one step at a time** with checkpoints | Owner's process choice ("checkpoint after each step"). |

## Architecture decisions (Eng)

| # | Decision | Why / consequences |
|---|---|---|
| A1 | **Single Next.js 15 monolith**; webhooks are route handlers, not a separate Express service | Serverless webhooks are fine; idempotency lives in the DB (unique key), not process isolation; fewer moving parts. Revisit only if volume/isolation demands. |
| A2 | **Money = integer kobo** everywhere; ₦ conversion only at UI/provider edges | Avoids float bugs ("costliest kind"). Monnify (₦) converted inside `monnify.ts`. |
| A3 | **Server re-prices from the DB; client prices ignored; totals via the pure, tested `calculateOrderTotal`** | Anti-tamper; single source of truth for money math. |
| A4 | **`PaymentProvider` interface** (`initiate/verify/handleWebhook`) + registry; orchestration in `payments/service.ts` | Swap/add processors without touching checkout; providers stay pure. |
| A5 | **Never trust the browser redirect or the raw webhook body to mark paid**: always server-to-server `verify()` + amount match, idempotent via `PaymentWebhookEvent` and a conditional `updateMany` | Brief requirement; Monnify docs flag tampering. |
| A6 | **Separate `PaymentTransaction` ledger** (raw initiate/verify payloads, env) from `Order` | Audit & reconciliation; CSV export. |
| A7 | **`PAYMENT_ENV` is an env var, shown read-only in admin** | Live credentials must not be switchable from a UI. |
| A8 | **Mock provider that reuses the real pipeline** (decision travels as a webhook event; `verify()` reads it back) instead of stubbing orders directly | No sandbox keys existed; exercises idempotency/verify/amount guard for free. *Trade-off:* mock success endpoint is unauthenticated when enabled → needs a prod guard (open P0). |
| A9 | *(replaced by H3)* **Stock is checked at checkout but deducted when payment is confirmed** (and restored if a paid order is cancelled) | Avoids holding stock for abandoned checkouts. *Trade-off:* oversell window; pending orders never expire. |
| A10 | **Auth.js v5 beta, JWT sessions, no DB adapter; edge-safe config split (`auth.config.ts` vs `auth.ts`); role re-read from DB each `jwt()`** | Edge middleware can't run Prisma/bcrypt; stateless sessions; role changes take effect immediately. Costs a query per session read; beta dependency. |
| A11 | **Section-scoped STAFF** via `User.sectionScopes[]`, enforced in catalog/inventory | Brief: "supermarket-only stock manager". Not extended to orders/payments/reports (gap). |
| A12 | **Staff invites = copyable token link** (`/join?token=`), not email | No email provider yet. |
| A13 | **Customers in admin = orders grouped by email** + `CustomerNote` keyed by email | Follows from P2. |
| A14 | *(replaced by H13)* **Admin option editing replaces all option groups on save** | Simplest correct admin UX. *Trade-off:* option IDs change on every product save → stale carts break (KNOWN_ISSUES P2). |
| A15 | **Product illustrations chosen by keyword regexes over name+category** (first match wins; packaged-grocery rules before prepared-food) | No photos; every card gets a fitting image. Order matters (documented in `product-art.tsx`). |
| A16 | **Tailwind v3 with CSS-variable semantic tokens**; `.theme-admin` flips them | Dark storefront / light admin from the same components. Tailwind 4 was not adopted for stability. |
| A17 | *(replaced by H12)* **In-memory rate limiter** | Simple v1; documented as insufficient for serverless. |
| A18 | **`force-dynamic` on DB pages; no caching layer** | Catalog/price edits must appear instantly; traffic is small. |
| A19 | **Server Actions instead of a REST API** | Fewer layers for an internal app; Zod at each boundary. |
| A20 | **Local dev DB = Homebrew Postgres 16** | No Docker on the dev machine. |

## December 2026: production hardening (Eng, except where marked)

| # | Decision | Why / consequences |
|---|---|---|
| H1 | **Orders open by a random 256-bit link**, not their number | Guests have no login, so the link is the key. `/track` swaps number and email for it |
| H2 | **Unsafe production settings stop the app** instead of printing a warning | A warning in a log is easy to miss when mock payments are on |
| H3 | **Stock is held when an online order is placed**, sold when paid, released on expiry. Replaces A9 | Two people can no longer pay for the last item. Cost: an abandoned checkout holds stock for up to an hour |
| H4 | **WhatsApp orders hold no stock until an attendant confirms** | Sending a message is free, so anyone could empty the shelves |
| H5 | **WhatsApp checkout** (Owner). The attendant confirms, then the customer pays by secure link | A message must never mark an order paid |
| H6 | **Bank transfer recording exists but is off** | It is the one way to paid without a provider's answer, so it is the owner's choice. Administrator only, exact amount, logged |
| H7 | **Exact amount only.** Replaces the 1-kobo tolerance | Amounts are whole kobo, so there is nothing to tolerate |
| H8 | **A new reference for every payment attempt** | Providers refuse a reused one |
| H9 | **Webhooks answer 5xx on failure**, and events are done only when processed. A job re-checks open payments | So a short outage cannot lose a payment |
| H10 | **Money for an expired or cancelled order is never ignored.** An expired order is revived if stock allows; otherwise staff are told to refund | The customer has paid either way |
| H11 | **Staff act on an order only if every item is theirs**; they see their part of mixed ones | One status covers the whole order, so half of it cannot be moved alone |
| H12 | **Rate limits in Postgres.** Replaces A17 | Works across servers with no extra service to pay for |
| H13 | **Option ids stay the same when a product is edited.** Replaces A14 | Open carts keep working |
| H14 | **Lagos time everywhere**, through `src/lib/business-time.ts` | Servers run on UTC |
| H15 | *(Superseded by H27)* **Dashboard gold is darker** (`rgb(133 93 28)`) than the brand gold | `#c9973a` on white cannot be read comfortably (2.6:1). The shop keeps the brand gold on charcoal |
| H16 | **Google sign-in removed** | Unused, and it could attach itself to an existing staff account |
| H17 | **Vercel Schedules, every 15 minutes**, not Cron Jobs | Vercel calls Cron Jobs legacy. Ordinary visits also trigger the work |
| H18 | **`admin:create` prints a one-time link** | No shared or default password ever exists in production |
| H19 | **Font files live in the repo**, not fetched from Google at build | A bad answer from Google failed a build on 22 December 2026 and could have blocked a release. Includes the letters Yoruba and Igbo need |
| H20 | **No refunds on paid orders** (owner decision, 22 December 2026, reported as agreed with the lawyer). Money still goes back for double charges, payments after cancellation, items not supplied and orders Fadiva cancels; wrong or spoiled items are replaced or put right | They sell food. The exceptions and the "rights the law gives you" line stay because a blanket ban cannot remove statutory rights |
| H21 | **Order records kept 1 year** (owner, 22 December 2026), longer where tax or company law requires; refunds that are due go out within 7 business days | Six years is the usual legal minimum for sales and payment records. Nothing deletes old orders automatically |
| H22 | **Delivery is priced by location**, by an attendant on WhatsApp (owner's voice note, 22 December 2026). Checkout shows no fee; staff must type one to confirm; an unpriced delivery order cannot be paid online, pickup can. The flat fee remains as a setting | The shop checks each trip in a delivery app, so no fixed price is right. A blank fee is refused so nobody gives delivery away by accident |
| H23 | **Bank transfer at launch** (owner, 23 December 2026). An admin enters the business account in Settings; it shows only on the private payment page of a confirmed WhatsApp order. Every change of account is written to the audit log. A transfer can be recorded even after the order expired | OPay and Moniepoint come later. A person still has to see the money in the account before an order is paid |
| H24 | **The site connects through the pooled database address** when the host offers one, five connections per instance | On 23 December 2026 the test site hit "too many connections" during ordinary payment testing: the add-on's `DATABASE_URL` is the direct string |
| H25 | **Moniepoint (Monnify) only; no OPay for now** (owner's developer, 23 December 2026) | One provider is enough at launch. OPay's code stays, and its button and name stay hidden while it has no keys |
| H26 | **Real photos on the home page, section headers and sample items** (owner's developer, 23 December 2026). Replaces the P8 hero; the SVG illustrations stay for items without a picture | The drawn icons made the shop look empty. They are licensed stock photos, listed in `PHOTO_SOURCES.md`, until Fadiva supplies its own. A real item never gets a stock photo by itself, so customers are not shown a picture of something else |
| H27 | **White, black and yellow, after the flyers** (board review, 24 December 2026), replacing gold on dark. Yellow (`--brand`) is only ever a background; the supermarket is black and Fadiva's Delight yellow | It is their real identity. Yellow type on white cannot be read, so links are black with a yellow underline |
| H28 | **Two arms: Fadiva Supermarket and Fadiva's Delight** (café, bakery, restaurant), with a `/delight` page | The board's structure. The Delight is a landing page, not a fifth section, so carts, stock and permissions are unchanged |
| H29 | **Bakery is a section of its own**, treated as food, so the one packaging fee per order applies as it did when bread was a café item | Its own staff access, reports and page. Staff who had Café do not get Bakery until an administrator ticks it |
| H30 | **Not built yet from the board's review:** till stock sync, delivery zones, loyalty, reservations, reviews, reorder | Each needs a decision or details from Fadiva first |


## Superseded / reversed decisions

- *Customer accounts + Google login + account area* (original brief, partly built as `/register`, `/login` for customers, `/account` plan) → **removed** after P2.
- *`/register?invite=` for staff invites* → replaced by `/join?token=` (the old link broke when `/register` was deleted).
- *Mock state stored in `PaymentTransaction.rawVerifyResponse`* → replaced by reading the latest `PaymentWebhookEvent` (the orchestrator overwrote the field).
- *Project dir `fadiva`* → briefly used, final name `Fadiva Website` to match the tool-managed working directory.

## Open decisions (need the owner)

See "Business decisions to confirm" in [PRODUCTION_READINESS.md](PRODUCTION_READINESS.md).
