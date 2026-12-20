# Features

Legend: ✅ built & exercised · 🟡 built but partial/limited · ⚠️ built but **unverified against the real world** · ❌ not built

## Storefront (public)

| Feature | Status | Notes |
|---|---|---|
| Home page: hero with animated café backdrop, brand story, 3 section entry cards, featured items | ✅ | Backdrop is CSS/SVG (glow, steam, drifting motes), honours `prefers-reduced-motion`. |
| Section browse `/supermarket` `/cafe` `/restaurant` | ✅ | Category chips + debounced search, both synced to URL query (`?category=&q=`). |
| Product detail `/{section}/{slug}` | ✅ | Option groups (radio/checkbox, price deltas, required/min/max), quantity stepper capped at stock, SKU & low-stock badge for supermarket. |
| Product imagery | ✅/🟡 | Real photo if `Product.imageUrl` set, else keyword-matched brand SVG illustration (~20 glyphs). **No upload UI** — URL field only. |
| Unified mixed cart `/cart` | ✅ | Client-side (zustand, `localStorage` key `fadiva-cart-v1`), per-section subtotals, qty edit, remove. |
| Checkout (3 steps: Review → Delivery/Pickup → Details) | ✅ | Live totals; packaging fee only if food items; delivery fee only for delivery. |
| Delivery | 🟡 | Address capture + **flat** fee + static "45–90 min" copy. No zones, no address validation. |
| Pickup | ✅ | Location + time-slot picker from opening hours/lead time/interval; slot re-validated server-side. ⚠️ No timezone handling (see KNOWN_ISSUES). |
| Guest checkout (name, email, phone) | ✅ | No account required — owner decision. |
| Payment method choice (OPay / Moniepoint) | ✅ | Shows only providers that are configured (or both in mock mode). |
| Payment return page + order confirmation | ✅ | Return page re-verifies server-side; handles paid/pending/failed/amount-mismatch. |
| `/track` order lookup (order no. + email) → status timeline → **Reorder** | ✅ | Reorder adds still-available items to the cart. |
| "Prices are subject to change" + packaging-fee notices | ✅ | Footer, home, product, cart, checkout (text editable in Settings). |
| Customer accounts, order history, saved addresses, Google login | ❌ (by decision) | Removed per owner: guests only. |
| Email/SMS order confirmation | ⚠️ | Code path exists but only logs to server console (see Integrations). |
| Legal pages (privacy, terms, contact), cookie notice | ❌ | |
| SEO extras (sitemap, robots, structured data), analytics | ❌ | Basic metadata + favicon only. |

## Payments

| Feature | Status | Notes |
|---|---|---|
| `PaymentProvider` abstraction (initiate / verify / handleWebhook) | ✅ | |
| OPay provider | ⚠️ | HMAC-SHA512 webhook check, status query. **Never run against real OPay.** |
| Monnify (Moniepoint) provider | ⚠️ | Basic-auth token, init, v2 verify, `monnify-signature` HMAC-SHA512, ₦↔kobo at the edge. **Never run against real Monnify.** |
| Mock provider + simulated hosted checkout (`PAYMENTS_MOCK=1`) | ✅ | Pay / Fail / Abandon (+ `underpay` used by the smoke test). Dev only. |
| Idempotent webhooks (`PaymentWebhookEvent` unique key) | ✅ | |
| Server-side verify + amount-tamper rejection | ✅ | `amountMatches` tolerance 1 kobo; mismatch → order stays unpaid, tx `FAILED`. |
| `PaymentTransaction` audit ledger (raw initiate/verify payloads, environment) | ✅ | |
| Refund/void **flagging** | 🟡 | Sets `REFUND_REQUESTED`/`VOIDED` only. No provider refund API; `REFUNDED` status is never set. |
| Sandbox/live switch | ✅ | `PAYMENT_ENV` env var (deliberately not a UI toggle). |

## Admin dashboard (`/admin`, ADMIN + STAFF)

| Area | Status | Notes |
|---|---|---|
| Dashboard | ✅ | Revenue today/7d/30d, revenue by section, in-progress/completed/cancelled counts, delivery vs pickup split (7d), low-stock alerts, awaiting-payment count. |
| Orders list | ✅ | Filter: status, section, fulfilment, payment method, date range; search order no./name/email/phone; 25/page. |
| Order detail | ✅ | Items, customer, delivery/pickup, payments, timeline w/ actor; one-click status workflow; refund/void flags. |
| Catalog CRUD per section | ✅ | Supermarket fields (SKU, barcode, unit, pack, tracking, stock, threshold); café/restaurant **options editor**; availability toggle; featured flag. **STAFF limited to their sections.** |
| Bulk price update | ✅ | All products, one save; section-scoped for staff. |
| Inventory | ✅ | +/- adjustments with reason → `InventoryLog`; recent adjustments; daily-availability chips. |
| Customers | ✅ | Aggregated **by checkout email** (no user rows): orders, lifetime spend, last order; per-customer history + internal note (`CustomerNote`). |
| Payments & reconciliation | ✅ | Ledger with filters (provider/status/section/date), totals, **CSV export** (≤5000 rows). |
| Reports | ✅ | 14-day sales bar chart, sales by section (30d) and by category (30d). Not exportable. |
| Staff & roles | ✅ | Change role/section scopes; invite link (7-day token) → `/join`. **Invite email is not sent** — admin copies the link. |
| Settings | ✅ | Business info, packaging fee, flat delivery fee, delivery/pickup toggles, checkout notice; shows (read-only) payment environment. |
| Pickup-hours / location editor | ❌ | Read-only list in Settings; edit DB/seed. |
| Delivery zones | ❌ | `DeliveryZone` model exists, unused (flat fee decided). |
| Tax / service charge | ❌ | `Settings.taxPercent/serviceChargePercent` columns exist, unused. |
| Image upload | ❌ | |
| Audit log viewer | ❌ | `AuditLog` is written on key actions; no UI. |

## Platform / cross-cutting

| Feature | Status |
|---|---|
| Auth.js v5 credentials login, bcrypt (cost 12), edge-gated `/admin`, JWT with role refresh | ✅ |
| Section-scoped STAFF permissions | 🟡 — enforced for catalog/inventory/bulk-prices only; **orders, payments, customers, reports are visible/editable by any STAFF** |
| Rate limiting (login 8/10 min, checkout 12/5 min, payment-start 20/5 min per IP) | 🟡 — in-memory, per instance |
| Zod validation on every action, server-side re-pricing | ✅ |
| Responsive/mobile-first UI, focus rings, semantic HTML, labels | ✅ (no formal a11y audit) |
| Unit tests (money, order totals, payment providers) | ✅ 31 tests |
| E2E/browser tests, CI, monitoring, backups | ❌ |
