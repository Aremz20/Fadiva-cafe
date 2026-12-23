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
    MW[src/middleware.ts<br/>security policy, first gate on /admin]
    RSC[Server Components<br/>+ Server Actions]
    WH[/api/payments/:provider/webhook/]
    AUTH[/api/auth/*<br/>Auth.js JWT/]
    subgraph Domain["src/server + src/lib"]
      ORD[orders.ts · stock.ts<br/>order-lifecycle.ts]
      PAY[payments/service.ts<br/>orchestration]
      PROV[PaymentProvider<br/>OPay · Monnify · Mock]
      CAT[catalog · settings · pickup]
      ADMSRV[server/admin/*]
      PURE[lib: money, order-total,<br/>checkout-schema, whatsapp]
      NOTIF[notifications<br/>Resend · Termii · console]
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
| Pure domain logic | `src/lib/` | Money, order totals, cart store, validation schemas, section metadata, statuses, Lagos dates, WhatsApp message | No DB/IO (except `prisma.ts`, `auth-helpers.ts`). Unit-tested. |
| Server domain | `src/server/` | DB access, payment orchestration, order creation, admin queries | `import 'server-only'`. Prisma lives here. |
| Providers | `src/server/payments/*` | HTTP + signature handling per processor, behind `PaymentProvider` | Providers never touch the DB (except `mock.ts`, dev-only). |
| UI routes | `src/app/(storefront)`, `src/app/admin` | RSC pages + Server Actions (`actions.ts`) | Authorise inside actions; validate with Zod. |
| Components | `src/components` | `ui/` primitives, `brand/`, `catalog/`, `cart/`, `checkout/`, `site/`, `admin/` | Client components only where interactive. |

## 3. Request/response patterns

- **Reads**: Server Components query Prisma directly (via `src/server/*`), marked `dynamic = 'force-dynamic'` (no caching; catalog changes appear instantly).
- **Writes**: Server Actions (`'use server'`), next to their page — see [API_AND_ROUTES.md](API_AND_ROUTES.md).
- **Route handlers**: Auth.js, payment webhooks, the scheduled job, a health check, photo uploads and three CSV downloads.
- **Cart** is purely client-side (zustand + `localStorage`). The server is sent only `{productId, quantity, optionValueIds[]}` and answers with current prices, both when the cart is opened and at checkout. A price from the browser is never used.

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
  A->>DB: INSERT Order(PENDING_PAYMENT)+Items, hold stock
  A-->>C: private link → /checkout/payment/:token
  C->>A: startPayment(token, OPAY|MONNIFY)
  A->>DB: INSERT PaymentTransaction(INITIATED), new reference
  A->>P: initiate(reference, amount) → checkoutUrl
  A->>DB: tx = PENDING (+ raw initiate response)
  A-->>C: redirect to provider hosted checkout
  C->>P: pays
  par provider → server
    P->>W: POST webhook (signed)
    W->>A: ingestWebhook: check signature, record event, process once
  and browser return
    C->>A: GET /checkout/return?ref=…
  end
  A->>P: verify(reference)   (server-to-server — never trust the redirect)
  A->>A: amountMatches(asked, paid)?
  A->>DB: lock order, applyVerifiedPayment: RECEIVED, PAID,<br/>held stock becomes sold, logs
  A-->>C: redirect /order/:token
```

Both arrows are safe to run together and repeatedly: the order row is locked, and a webhook event is finished only when `processedAt` is set. If anything fails, the webhook answers 5xx so the provider tries again, and the scheduled job re-checks open attempts every 15 minutes.

**WhatsApp orders** start as `PENDING_CONFIRMATION` and hold no stock. An attendant sets the final quantities and delivery fee, which re-prices the order on the server, holds the stock and moves it to `PENDING_PAYMENT`. The customer then pays through the same steps as above.

## 5. Order status

```mermaid
stateDiagram-v2
  [*] --> PENDING_PAYMENT: online checkout
  [*] --> PENDING_CONFIRMATION: WhatsApp checkout
  PENDING_CONFIRMATION --> PENDING_PAYMENT: attendant confirms
  PENDING_CONFIRMATION --> EXPIRED: 24 hours
  PENDING_PAYMENT --> RECEIVED: payment verified (system only)
  PENDING_PAYMENT --> EXPIRED: 60 min online, 12 h WhatsApp
  EXPIRED --> RECEIVED: late payment, if stock allows
  RECEIVED --> PREPARING
  PREPARING --> READY
  READY --> OUT_FOR_DELIVERY: delivery
  READY --> READY_FOR_PICKUP: pickup
  OUT_FOR_DELIVERY --> COMPLETED
  READY_FOR_PICKUP --> COMPLETED
```

Staff can cancel at any point before completion. Cancelling puts stock back once, and flags a refund if money was paid. The rules are in `src/lib/order-status.ts`; changes go through `src/server/order-lifecycle.ts`.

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

`src/middleware.ts` adds the security policy to every page and turns signed-out visitors away from `/admin`. The checks that count are in each page, action and route. Details: [AUTH_AND_SECURITY.md](AUTH_AND_SECURITY.md).

## 8. Frontend structure

- Route groups: `(storefront)` (header/footer layout) and `admin` (its own `AdminShell`, `.theme-admin` light theme).
- Brand system: Tailwind tokens in `tailwind.config.ts`, CSS-variable themes in `src/app/globals.css`, fonts kept in `src/app/fonts` (Cormorant Garamond display + Inter body), photo hero with slow motion (`cafe-backdrop.tsx`, CSS keyframes, `prefers-reduced-motion` aware), SVG illustrations for items without a photo (`product-art.tsx`), stock photos in `public/images` (see `PHOTO_SOURCES.md`).
- Interactive islands: product options form, quick-add, catalog toolbar (URL-synced filters), cart, 3-step checkout flow, payment method picker, admin shell/forms/charts.

## 9. Infrastructure

Nothing is deployed. Target: Vercel, Prisma Postgres, Cloudflare R2, Resend and Termii, with the domain at Namecheap. The app keeps no state on the server between requests, so it can run on many instances at once. See [DEPLOYMENT.md](DEPLOYMENT.md).

## 10. Module map (most important files)

| File | Why it matters |
|---|---|
| `src/lib/money.ts` | kobo ⇄ ₦ conversion & formatting |
| `src/lib/order-total.ts` | **the** totals function (packaging/delivery/discount) |
| `src/server/orders.ts` | Creates orders; confirms WhatsApp orders |
| `src/server/order-lifecycle.ts` | Every status change. `applyVerifiedPayment` is the only way to paid |
| `src/server/stock.ts` | Hold, release, sell and return stock |
| `src/server/payments/service.ts` | initiate / confirm / ingest webhook / mark paid |
| `src/server/payments/{opay,monnify,mock}.ts` | provider implementations |
| `src/server/payments/types.ts` | `PaymentProvider` contract |
| `src/server/admin/*` | admin queries (dashboard, orders, catalog, payments, reports, customers) |
| `src/auth.ts` / `src/auth.config.ts` / `src/middleware.ts` | Sign-in and the first gate |
| `src/server/maintenance.ts` | The scheduled job |
| `src/env.ts` | validated env access (fails fast) |
| `prisma/schema.prisma` | data model |
