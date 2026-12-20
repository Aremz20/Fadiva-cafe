# Routes, route handlers & server actions

Fadiva has **no REST/GraphQL API for its own UI**: pages are Server Components and mutations are Server Actions. The only HTTP endpoints are Auth.js, the payment webhook and a CSV export.

## Pages — storefront (`src/app/(storefront)`, public)

| URL | File | Purpose |
|---|---|---|
| `/` | `page.tsx` | Home: hero + café backdrop, 3 sections, brand story, featured (6) |
| `/{supermarket\|cafe\|restaurant}` | `[section]/page.tsx` | Browse; `?category=<slug>&q=<text>`; invalid section → 404 |
| `/{section}/{slug}` | `[section]/[slug]/page.tsx` | Product detail; unavailable → 404 |
| `/cart` | `cart/page.tsx` | Client cart |
| `/checkout` | `checkout/page.tsx` | 3-step flow (settings + pickup locations/slots loaded server-side) |
| `/checkout/payment/{orderNumber}` | `checkout/payment/[orderNumber]` | Pick OPay/Moniepoint; redirects to confirmation if not `PENDING_PAYMENT` |
| `/checkout/return?ref=` | `checkout/return` | Provider return URL → server-side `confirmPaymentByReference` → redirect/status |
| `/checkout/confirmation/{orderNumber}` | `checkout/confirmation/...` | Receipt/status. **Anyone with the order number can view it** (no email check; order numbers are guessable sequences — see KNOWN_ISSUES) |
| `/checkout/mock/{provider}/{reference}` | `checkout/mock/...` | Simulated hosted checkout. 404 unless `PAYMENTS_MOCK=1` and not live |
| `/track?order=&email=` | `track/page.tsx` | Guest lookup (order number + case-insensitive email) → status, timeline, reorder |
| `/login` | `login/` | **Staff** sign-in (rate-limited). Customers don't use it |
| `/join?token=` | `join/` | Accept staff invite → set name/password → signed in as invited role |

## Pages — admin (`src/app/admin`, ADMIN or STAFF; layout calls `requireStaff()`)

| URL | Who | Notes |
|---|---|---|
| `/admin` | staff+ | Dashboard |
| `/admin/orders`, `/admin/orders/{orderNumber}` | staff+ | **All sections, regardless of a staff member's `sectionScopes`** |
| `/admin/catalog` | staff+ | Section cards limited to the user's manageable sections |
| `/admin/catalog/{section}` · `/new` · `/{slug}` | section-scoped | `canManageSection` else 404 |
| `/admin/catalog/bulk-prices` | section-scoped rows | |
| `/admin/inventory` | section-scoped | |
| `/admin/customers`, `/admin/customers/{email}` | staff+ | Guest customers grouped by email |
| `/admin/payments` | staff+ | Ledger + filters |
| `/admin/reports` | staff+ | Charts/tables |
| `/admin/staff` | **ADMIN only** (`requireAdmin`) | non-admin → redirect `/admin?error=forbidden` |
| `/admin/settings` | **ADMIN only** | |

## Route handlers

| Method + path | File | Behaviour |
|---|---|---|
| `GET/POST /api/auth/[...nextauth]` | `api/auth/[...nextauth]/route.ts` | Auth.js handlers (Node runtime) |
| `POST /api/payments/{opay\|monnify\|moniepoint}/webhook` | `api/payments/[provider]/webhook/route.ts` | Node runtime, raw body. Returns **401** bad signature · **200** `{deduped:true}` duplicate · **202** no reference · **200** `{ok,outcome}` processed · **200** `{error:'internal error'}` on exception (⚠️ never retried — KNOWN_ISSUES P1). |
| `GET /admin/payments/export` | `admin/payments/export/route.ts` | CSV; **403** unless ADMIN/STAFF; honours `provider,status,section,from,to`; max 5000 rows |

Middleware (`middleware.ts`): matcher `/admin/:path*`; `authorized()` allows only `ADMIN`/`STAFF` (unauthenticated → redirected to `/login?callbackUrl=…`). Note the export route is under `/admin` so it's also edge-gated *and* checks the session itself.

## Server Actions

| Action | File | Guard | Rate limit | Does |
|---|---|---|---|---|
| `placeOrder(payload)` | `checkout/actions.ts` | public | 12 / 5 min / IP | Zod-parse → `createPendingOrder` |
| `startPayment(orderNumber, provider)` | `checkout/payment/actions.ts` | public | 20 / 5 min / IP | Order must be `PENDING_PAYMENT` → `initiatePaymentForOrder` → checkout URL |
| `decideMockPayment(provider, ref, decision)` | `checkout/mock/actions.ts` | **env flag only** (`PAYMENTS_MOCK` && !live); **no auth** | – | Feeds a synthetic webhook through the real ingest path, redirects to return page |
| `authenticate(prev, form)` | `login/actions.ts` | public | 8 / 10 min / IP | `signIn('credentials')` |
| `acceptInvite(prev, form)` | `join/actions.ts` | invite token | **none** | Validates token/expiry → upserts user with invited role → `signIn` |
| `signOutAction()` | `admin/actions.ts` | – | – | |
| `saveProduct(prev, form)` | `admin/catalog/actions.ts` | staff + `canManageSection` | – | Create/update product; **replaces all option groups** each save; audit |
| `toggleAvailability(form)` | same | staff + scope | – | |
| `bulkUpdatePrices(form)` | same | staff + per-row scope | – | Fields named `price:<productId>` (₦) |
| `adjustStock(form)` | `admin/inventory/actions.ts` | staff + scope | – | delta or set; `InventoryLog` + audit |
| `updateOrderStatus(form)` | `admin/orders/actions.ts` | staff (no scope check) | – | Status event + audit + restock on paid-cancel + `notifyOrderStatus` |
| `flagTransaction(form)` | same | staff (no scope check) | – | `REFUND_REQUESTED` / `VOIDED` + audit |
| `saveCustomerNote(form)` | `admin/customers/[email]/actions.ts` | staff | – | upsert/delete `CustomerNote` |
| `saveSettings(prev, form)` | `admin/settings/actions.ts` | **admin** | – | upsert singleton Settings; revalidates `/checkout` |
| `setStaffRole(form)` | `admin/staff/actions.ts` | **admin** | – | Cannot change own role; STAFF scopes from comma list |
| `inviteStaff(prev, form)` | same | **admin** | – | Creates `StaffInvite`; returns link `${NEXT_PUBLIC_APP_URL}/join?token=…` |

## Checkout payload (`src/lib/checkout-schema.ts`)

```ts
{
  items: [{ productId, quantity (1–99), optionValueIds: string[] }],  // NO prices accepted
  customerName, email, phone (/^[0-9+()\-\s]{7,20}$/), customerNote?,
  fulfillmentType: 'DELIVERY' | 'PICKUP',
  delivery?: { line1, line2?, city, area?, landmark? },   // required when DELIVERY
  pickup?:   { pickupLocationId, pickupSlot (ISO datetime) } // required when PICKUP
}
```
Server checks (`createPendingOrder`): product exists & available · stock ≥ qty (if tracked) · required/min/max option rules · option value available · delivery/pickup enabled in Settings · pickup location active · slot ∈ generated slots · then `calculateOrderTotal` and persist with a per-day order number (retry ×3 on collision).

## Reference formats

- Order number: `FDV-YYYYMMDD-NNNN` (server-local date; NNNN = today's order count + 1).
- Payment reference: `FDV-{orderNumber}-{OPAY|MONNIFY}` upper-cased → e.g. `FDV-FDV-20260830-0001-OPAY`. The return page infers the provider from the `-MONNIFY` suffix.
- Cart `localStorage` key: `fadiva-cart-v1`; line key = `productId` + sorted option value ids.
