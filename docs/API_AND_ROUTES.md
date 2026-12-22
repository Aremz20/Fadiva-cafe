# Pages, routes and actions

The site has no public API. Pages read on the server and forms use Server Actions.

## Shop (public)

| Address | Notes |
|---|---|
| `/` | Home |
| `/supermarket`, `/cafe`, `/restaurant` | `?category=` and `?q=`. The list lives in `[section]/(list)` so that missing pages can answer 404 |
| `/{section}/{slug}` | Product |
| `/cart`, `/checkout` | |
| `/checkout/payment/{token}` | Choose a provider |
| `/checkout/return?ref=` | Where providers send customers back. Asks the provider, then goes to the order |
| `/checkout/mock/…` | Simulated provider. 404 unless mock payments are on |
| `/order/{token}` | The customer's order. Private link |
| `/track` | Order number and email |
| `/privacy`, `/terms`, `/delivery`, `/refunds`, `/contact` | |
| `/login`, `/join?token=` | Staff |

## Dashboard (staff)

`/admin`, `/admin/orders`, `/admin/orders/{number}`, `/admin/catalog`, `/admin/catalog/{section}` (`/new`, `/{slug}`, `/categories`), `/admin/catalog/bulk-prices`, `/admin/inventory`, `/admin/customers`, `/admin/customers/{email}`, `/admin/payments`, `/admin/reports`, `/admin/account`.
Administrators only: `/admin/staff`, `/admin/settings`.

What staff see depends on their sections: [AUTH_AND_SECURITY.md](AUTH_AND_SECURITY.md).

## Route handlers

| Route | Who | Answers |
|---|---|---|
| `POST /api/payments/{opay,monnify,moniepoint}/webhook` | Providers | 200 done or already done · 401 bad signature · 404 unknown provider · 5xx try again |
| `GET /api/cron/maintenance` | Scheduler, `Authorization: Bearer $CRON_SECRET` | 200 with a summary · 401 · 503 if no secret is set |
| `GET /api/health` | Anyone | 200 or 503 |
| `POST /api/admin/uploads` | Staff of that section | The photo's address |
| `GET /admin/orders/export`, `/admin/payments/export`, `/admin/reports/export` | Staff | CSV, limited to what they may see |
| `/api/auth/*` | Auth.js | |

## Server actions

| File | Actions | Who |
|---|---|---|
| `checkout/actions.ts` | `placeOrder`, `refreshCart` | Anyone, limited |
| `checkout/payment/actions.ts` | `startPayment` | Holder of the order link, limited |
| `checkout/mock/actions.ts` | `decideMockPayment` | Local only |
| `track/actions.ts` | `trackOrder` | Anyone, limited |
| `login/actions.ts`, `join/actions.ts` | `authenticate`, `acceptInvite` | Anyone, limited |
| `admin/orders/actions.ts` | `updateOrderStatus`, `confirmWhatsapp`, `recheckPayment`, `resolveAttention`, `resendNotification` | Staff who have every section in the order |
| | `updateRefund`, `recordTransfer` | Administrators |
| `admin/catalog/actions.ts` | `saveProduct`, `toggleAvailability`, `bulkUpdatePrices`, `saveCategory`, `deleteCategory` | Staff of that section |
| `admin/inventory/actions.ts` | `adjustStock` | Staff of that section |
| `admin/customers/[email]/actions.ts` | `saveCustomerNote` | Staff who can see that customer |
| `admin/account/actions.ts` | `changePassword` | Yourself |
| `admin/settings/actions.ts` | `saveSettings`, `savePickupLocation` | Administrators |
| `admin/staff/actions.ts` | `setStaffRole`, `inviteStaff`, `sendPasswordReset`, `cancelInvite` | Administrators |

## Formats

- Order number: `FDV-YYYYMMDD-XXXXX`, Lagos date and a random ending. Not a secret, and opens nothing by itself.
- Payment reference: the order number, `OP` or `MN`, and a random ending. New for every attempt.
- Checkout sends product ids, quantities and option ids. Never prices.
