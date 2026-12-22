# Project overview

## What Fadiva is

**Fadiva — Supermarket & Café** is a Nigerian business that combines three operations under one brand:

| Section | What it sells | Notes |
|---|---|---|
| **Supermarket** | Packaged goods, produce, household items | Sold by unit/pack/weight; SKU/barcode; **stock-count tracking** |
| **Café** | Drinks, fruit juice, parfait, bread, snacks | Quick-order items; options like "sweet / unsweetened" |
| **Restaurant** | Nigerian / Full English / American breakfasts, protein mains, rice dishes | Sit-down or takeaway; options like sauce/style choice |

This codebase is the **online ordering website and admin back-office** for all three.

## The problem it solves

A grocery run, a coffee stop and a proper meal normally mean three different places (and three different ordering processes). The owner wants customers to fill **one cart across all three sections**, pay **once** with Nigerian payment methods, and choose **delivery or pickup** — while staff get a single dashboard to fulfil orders, manage stock and menus, and reconcile payments.

Context from the owner's brief: most Nigerian traffic is **mobile**; Naira is the only currency; a flat **packaging fee** applies to food orders; menu prices change often ("prices are subject to change" must appear near checkout) so **bulk price editing** is a first-class admin tool; live **OPay** and **Moniepoint** merchant accounts already exist.

## Intended users

| User | Needs | How the product serves them |
|---|---|---|
| **Customer / diner / shopper** (mostly on phones) | Browse, order fast, pay with a familiar Nigerian method, know when it's ready | Mobile-first storefront, one cart, guest checkout with just an email, `/track` status page, reorder |
| **Café/restaurant staff** | See paid orders, move them through preparing → ready → out for delivery/ready for pickup, mark items unavailable when sold out | `/admin/orders` workflow, availability toggles |
| **Supermarket stock manager** | Keep stock accurate, spot low stock | Section-scoped staff role, inventory adjustments + log, low-stock alerts |
| **Owner / admin** | Revenue by section, reconcile payments, change prices/fees, manage staff | Dashboard, reports, payments ledger + CSV, bulk prices, settings, staff management |

## Product vision / intended final experience

1. Customer lands on a warm, branded home page (dark charcoal + gold, serif display type, a subtly animated café backdrop) with three clear entry points.
2. Browses a section (category chips, search), opens an item, picks options, adds to the single cart (cart shows per-section subtotals).
3. Checkout in 3 steps — **Review → Delivery/Pickup → Details** — sees packaging/delivery fees and total live, then pays on the OPay or Moniepoint hosted page.
4. Returns to a confirmation page; gets an email/SMS with a tracking link (**intended** — notifications are not implemented yet).
5. Staff see the paid order instantly in the admin, progress it, and the customer can check status any time at `/track`.
6. Owner sees today/7-day/30-day revenue by section, low-stock alerts, payment reconciliation, and can change any price in seconds.

## Intended final product (the owner's definition of "done")

Everything in the original brief, v1:

- Public site for all three sections with section-appropriate browsing, mixed cart, delivery **and** pickup (address + fee/ETA; location + time slot).
- Two selectable payment methods with **server-side verification**, idempotent webhooks, amount-tamper protection and an audit ledger.
- Role-gated admin (admin / staff, with section-scoped staff) covering dashboard, orders, catalog, inventory, customers, payments/reconciliation, reports, staff, settings.
- Brand-consistent, accessible, fast, mobile-first.
- Real catalog data and photos; real notifications; deployed on Vercel + managed Postgres; payments switched to live only after sandbox sign-off and a small real transaction.

Where the current build deviates from the original brief (by owner decision or deferral): no customer accounts/Google login/saved addresses/order history (guest checkout + `/track` instead); flat delivery fee instead of delivery zones; no tax/service-charge logic; no image upload; no email/SMS. Details in [FEATURES.md](FEATURES.md) and [DECISIONS.md](DECISIONS.md).

## Business rules encoded in the software

- Prices stored in **kobo**; displayed `₦1,234.00`.
- **Packaging fee**: flat, charged **once** per order, **only if the order contains a café or restaurant item**. Default ₦200 (admin-editable).
- **Delivery fee**: **only for delivery**. Set per order by an attendant on WhatsApp; a flat fee can be used instead (Settings). Delivery/pickup can each be switched off in settings.
- **Pickup**: location + time slot generated from opening hours, a lead time (default 45 min) and slot interval (default 30 min).
- **Supermarket stock** (when `trackInventory`): checked at checkout, deducted when payment is **confirmed**, restored if a paid order is cancelled.
- **Order lifecycle**: `PENDING_PAYMENT → RECEIVED → PREPARING → READY → OUT_FOR_DELIVERY | READY_FOR_PICKUP → COMPLETED` (or `CANCELLED`).
- **Refunds/voids are not executed by the software** — admins flag them; the money moves in the OPay/Monnify dashboards.
