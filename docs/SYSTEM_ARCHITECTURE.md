# System architecture

A single **Next.js 15 (App Router)** application serves the storefront, the admin dashboard and the API/webhook endpoints, backed by **PostgreSQL via Prisma**. There is no separate backend service, queue or cache.

## 1. Component view

```mermaid
flowchart LR
  subgraph Browser
    SF[Storefront pages<br/>RSC + client islands]
    ADM[Admin pages<br/>RSC + forms]
    CART[(localStorage<br/>fadiva-cart-v1<br/>zustand)]
  end

  subgraph Next["Next.js app (Node runtime)"]
    MW[middleware.ts<br/>edge: gates /admin]
    RSC[Server Components<br/>+ Server Actions]
    WH[/api/payments/:provider/webhook/]
    AUTH[/api/auth/*<br/>Auth.js JWT/]
    subgraph Domain["src/server + src/lib"]
      ORD[orders.ts<br/>createPendingOrder]
      PAY[payments/service.ts<br/>orchestration]
      PROV[PaymentProvider<br/>OPay · Monnify · Mock]
      CAT[catalog · settings · pickup]
      ADMSRV[server/admin/*]
      PURE[lib: money, order-total,<br/>checkout-schema, rate-limit]
      NOTIF[notifications<br/>console / stubs]
    end
  end

  DB[(PostgreSQL)]
  OPAY[(OPay API)]
  MNFY[(Monnify API)]

  SF -- server actions --> RSC
  ADM -- server actions --> RSC
  SF <--> CART
  Browser --> MW --> RSC
  RSC --> ORD & PAY & CAT & ADMSRV
  ORD --> PURE
  PAY --> PROV --> OPAY & MNFY
  PAY --> NOTIF
  OPAY & MNFY -- webhook POST --> WH --> PAY
  Domain --> DB
  AUTH --> DB
```

## 2. Layers and responsibilities

| Layer | Location | Responsibility | Rules |
|---|---|---|---|
| Pure domain logic | `src/lib/` | Money, order totals, cart store, validation schemas, section metadata, rate limiter | No DB/IO (except `prisma.ts`, `auth-helpers.ts`). Unit-tested. |
| Server domain | `src/server/` | DB access, payment orchestration, order creation, admin queries | `import 'server-only'`. Prisma lives here. |
| Providers | `src/server/payments/*` | HTTP + signature handling per processor, behind `PaymentProvider` | Providers never touch the DB (except `mock.ts`, dev-only). |
| UI routes | `src/app/(storefront)`, `src/app/admin` | RSC pages + Server Actions (`actions.ts`) | Authorise inside actions; validate with Zod. |
| Components | `src/components` | `ui/` primitives, `brand/`, `catalog/`, `cart/`, `checkout/`, `site/`, `admin/` | Client components only where interactive. |

## 3. Request/response patterns

- **Reads**: Server Components query Prisma directly (via `src/server/*`), marked `dynamic = 'force-dynamic'` (no caching; catalog changes appear instantly).
- **Writes**: Server Actions (`'use server'`). 12 action files — see [API_AND_ROUTES.md](API_AND_ROUTES.md).
- **Route handlers**: only 3 — Auth.js (`/api/auth/[...nextauth]`), the payment webhook (`/api/payments/[provider]/webhook`), and the CSV export (`/admin/payments/export`).
- **Cart** is purely client-side (zustand + `localStorage`). It is sent to the server only at checkout as `{productId, quantity, optionValueIds[]}`; the server ignores any client price.

## 4. Checkout & payment data flow

```mermaid
sequenceDiagram
  autonumber
  participant C as Customer (browser)
  participant A as Server Actions
  participant DB as Postgres
  participant P as Provider (OPay/Monnify)
  participant W as Webhook route

  C->>A: placeOrder({items[ids,qty,options], contact, fulfilment})
  A->>DB: re-price from Product/OptionValue, validate stock/options/slot
  A->>DB: INSERT Order(PENDING_PAYMENT)+Items+StatusEvent
  A-->>C: orderNumber → /checkout/payment/:orderNumber
  C->>A: startPayment(orderNumber, OPAY|MONNIFY)
  A->>DB: UPSERT PaymentTransaction(INITIATED)
  A->>P: initiate(reference, amount) → checkoutUrl
  A->>DB: tx = PENDING (+ raw initiate response)
  A-->>C: redirect to provider hosted checkout
  C->>P: pays
  par provider → server
    P->>W: POST webhook (signed)
    W->>A: ingestWebhook: verify signature, record PaymentWebhookEvent (dedupe)
  and browser return
    C->>A: GET /checkout/return?ref=…
  end
  A->>P: verify(reference)   (server-to-server — never trust the redirect)
  A->>A: amountMatches(asked, paid)?
  A->>DB: tx: UPDATE Order PENDING_PAYMENT→RECEIVED (conditional), tx=PAID,<br/>stock drawdown + InventoryLog, StatusEvent, AuditLog
  A-->>C: redirect /checkout/confirmation/:orderNumber
```

Both arrows into `confirmPaymentByReference` are safe to run concurrently/repeatedly: the order flip is a conditional `updateMany({status:'PENDING_PAYMENT'})` inside a DB transaction, and webhook events are de-duplicated by a unique key. **Known gap:** if processing throws *after* the event row is stored, the route still answers HTTP 200 and the event is never retried ([KNOWN_ISSUES.md](KNOWN_ISSUES.md) P1).

## 5. Order status state machine

```mermaid
stateDiagram-v2
  [*] --> PENDING_PAYMENT: placeOrder
  PENDING_PAYMENT --> RECEIVED: payment verified (system)
  PENDING_PAYMENT --> CANCELLED: admin
  RECEIVED --> PREPARING
  PREPARING --> READY
  READY --> OUT_FOR_DELIVERY: delivery orders
  READY --> READY_FOR_PICKUP: pickup orders
  OUT_FOR_DELIVERY --> COMPLETED
  READY_FOR_PICKUP --> COMPLETED
  RECEIVED --> CANCELLED
  PREPARING --> CANCELLED
  READY --> CANCELLED
  OUT_FOR_DELIVERY --> CANCELLED
  READY_FOR_PICKUP --> CANCELLED
```
(`nextStatuses()` in `src/server/admin/orders.ts`. Cancelling a **paid** order restocks tracked supermarket items.) No automatic expiry exists for `PENDING_PAYMENT` orders.

## 6. Data model overview

```mermaid
erDiagram
  Category ||--o{ Product : has
  Product ||--o{ ProductOption : has
  ProductOption ||--o{ ProductOptionValue : has
  Order ||--o{ OrderItem : contains
  Product ||--o{ OrderItem : "snapshot ref (SetNull)"
  Order ||--o{ PaymentTransaction : "paid via"
  PaymentTransaction ||--o{ PaymentWebhookEvent : receives
  Order ||--o{ OrderStatusEvent : timeline
  Order }o--o| PickupLocation : "pickup at"
  Product ||--o{ InventoryLog : "stock history"
  User ||--o{ AuditLog : actor
  User ||--o{ StaffInvite : invites
  Settings
  CustomerNote
```
Full detail in [DATABASE.md](DATABASE.md).

## 7. Authentication & authorization (summary)

Edge `middleware.ts` runs the adapter-free Auth.js config and lets only `ADMIN`/`STAFF` into `/admin/*`. Each admin page/action then re-checks (`requireStaff`, `requireAdmin`, `canManageSection`). Sessions are stateless JWTs; the role is refreshed from the DB on every `jwt()` callback. Details: [AUTH_AND_SECURITY.md](AUTH_AND_SECURITY.md).

## 8. Frontend structure

- Route groups: `(storefront)` (header/footer layout) and `admin` (its own `AdminShell`, `.theme-admin` light theme).
- Brand system: Tailwind tokens in `tailwind.config.ts`, CSS-variable themes in `src/app/globals.css`, fonts via `next/font/google` (Cormorant Garamond display + Inter body), animated café hero backdrop (CSS keyframes, `prefers-reduced-motion` aware), SVG product illustrations (`product-art.tsx`).
- Interactive islands: product options form, quick-add, catalog toolbar (URL-synced filters), cart, 3-step checkout flow, payment method picker, admin shell/forms/charts.

## 9. Infrastructure

Nothing is deployed. Intended: **Vercel** (app) + **managed or VPS Postgres**, domain on **Namecheap**. No Docker/CI/IaC exists. The in-memory rate limiter and local-disk storage are single-instance assumptions that must change for serverless — see [DEPLOYMENT.md](DEPLOYMENT.md).

## 10. Module map (most important files)

| File | Why it matters |
|---|---|
| `src/lib/money.ts` | kobo ⇄ ₦ conversion & formatting |
| `src/lib/order-total.ts` | **the** totals function (packaging/delivery/discount) |
| `src/server/orders.ts` | `createPendingOrder` — re-pricing, validation, persistence |
| `src/server/payments/service.ts` | initiate / confirm / ingest webhook / mark paid |
| `src/server/payments/{opay,monnify,mock}.ts` | provider implementations |
| `src/server/payments/types.ts` | `PaymentProvider` contract |
| `src/server/admin/*` | admin queries (dashboard, orders, catalog, payments, reports, customers) |
| `src/auth.ts` / `src/auth.config.ts` / `middleware.ts` | auth |
| `src/env.ts` | validated env access (fails fast) |
| `prisma/schema.prisma` | data model |
