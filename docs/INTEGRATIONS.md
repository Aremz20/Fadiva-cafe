# Integrations

| Integration | Code | Status |
|---|---|---|
| OPay (cashier/checkout) | `src/server/payments/opay.ts` | ⚠️ written from docs, **never run against real OPay** |
| Moniepoint / Monnify (checkout) | `src/server/payments/monnify.ts` | ⚠️ written from docs, **never run against real Monnify** |
| Mock payment provider | `src/server/payments/mock.ts` | ✅ dev only |
| Email (Resend) / SMS (Termii) | `src/server/notifications/index.ts` | ❌ stubs; console driver only |
| Object storage (S3-compatible) | `src/server/storage/*` | ❌ interface + local driver; no S3 client; **no callers** |
| Google OAuth | `src/auth.ts` | inert (needs `AUTH_GOOGLE_*`; deliberately not in UI) |
| Google Fonts (build-time, `next/font`) | `src/app/layout.tsx` | ✅ Cormorant Garamond + Inter, self-hosted at build (needs internet at build) |

## Payment architecture

`src/server/payments/types.ts` defines `PaymentProvider`:

```ts
interface PaymentProvider {
  kind: 'OPAY' | 'MONNIFY';
  isConfigured(): boolean;                         // all creds present for current env
  initiate(input): Promise<{providerReference, providerTransactionId, checkoutUrl, raw}>;
  verify(reference): Promise<{status: PENDING|PAID|FAILED|ABANDONED, amountPaidKobo, currency, providerTransactionId, raw}>;
  handleWebhook({rawBody, headers}): Promise<{signatureValid, eventId, reference, status, amountPaidKobo, providerTransactionId, raw}>;
}
```
`registry.ts` returns the **Mock** provider for either kind when `paymentsMockEnabled` (`PAYMENTS_MOCK=1` and `PAYMENT_ENV != live`), else the real one. `service.ts` is the only code that mutates orders/transactions from payment events (see SYSTEM_ARCHITECTURE §4). Providers are pure HTTP + normalisation; only `mock.ts` reads the DB.

Environment switching: `opayBaseUrl()` / `monnifyBaseUrl()` in `src/env.ts` choose sandbox vs live base URL from `PAYMENT_ENV`. `PaymentTransaction.environment` records which env each attempt used.

### OPay — what the code assumes (VERIFY ALL OF THIS)

- Create: `POST {base}/api/v1/international/cashier/create`, headers `Authorization: Bearer <OPAY_PUBLIC_KEY>`, `MerchantId: <OPAY_MERCHANT_ID>`. Body: `country:'NG'`, `reference`, `amount:{total: <KOBO>, currency:'NGN'}`, `returnUrl`/`cancelUrl` = our return page, `callbackUrl` = `${NEXT_PUBLIC_APP_URL}/api/payments/opay/webhook`, `displayName`, `expireAt:30`, `userInfo`, `productList[{price: <KOBO>}]`. Expects `code:'00000'` and `data.cashierUrl`, `data.orderNo`.
- Status: `POST {base}/api/v1/international/cashier/status` with `Authorization: Bearer <HMAC-SHA512(body, OPAY_PRIVATE_KEY)>`; status map `SUCCESS→PAID`, `PENDING/INITIAL/PROCESSING→PENDING`, `CLOSE/EXPIRED/CANCELLED→ABANDONED`, else `FAILED`.
- Webhook body `{payload, sha512, type}`; signature = `HMAC-SHA512(JSON.stringify(payload), OPAY_PRIVATE_KEY)` compared with `timingSafeEqual`.
- **Risks to check against OPay's current docs:** (a) whether `amount.total` is minor units (kobo) or major; (b) whether re-`JSON.stringify`-ing `payload` reproduces OPay's exact signed bytes (key order/whitespace) — if not, valid webhooks will be rejected; (c) exact endpoint paths/headers for your OPay account type; (d) `OPAY_WEBHOOK_SECRET` is declared but unused.

### Monnify — what the code assumes (VERIFY ALL OF THIS)

- Auth: `POST {base}/api/v1/auth/login` with `Basic base64(API_KEY:SECRET_KEY)` → `responseBody.accessToken` (fetched on **every** call; no caching).
- Init: `POST {base}/api/v1/merchant/transactions/init-transaction` with **amount in NAIRA** (converted from kobo), `paymentReference`, `contractCode`, `redirectUrl`, `paymentMethods:['CARD','ACCOUNT_TRANSFER','USSD']`. Expects `responseBody.checkoutUrl` + `transactionReference` (stored as `providerTransactionId`).
- Verify: `GET {base}/api/v2/transactions/{transactionReference}` (the code passes `providerTransactionId` when present). Status map `PAID→PAID`, `PENDING/AWAITING_PAYMENT→PENDING`, `EXPIRED/CANCELLED/ABANDONED→ABANDONED`, else `FAILED`; `amountPaid` (₦) → kobo.
- Webhook: header `monnify-signature` = `HMAC-SHA512(rawBody, MONNIFY_SECRET_KEY)`; fields `eventType`, `eventData.{paymentReference,transactionReference,amountPaid,paymentStatus}`.
- **The webhook URL is NOT sent per transaction** — register `https://<domain>/api/payments/monnify/webhook` in the Monnify dashboard.
- **Risks to check:** whether Monnify's current signature scheme is HMAC over the raw body (vs. a field-concatenation hash for your account/version); `MONNIFY_WEBHOOK_SECRET` is declared but unused.

### Mock provider

`decision ∈ {success, fail, abandon, pending, underpay}`. The mock checkout page calls `decideMockPayment`, which sends a synthetic `{reference, decision}` webhook through the **real** `ingestWebhook`; `MockPaymentProvider.verify()` reads the latest `PaymentWebhookEvent.rawPayload.decision` for that reference (`underpay` → reports PAID for ₦50 less, exercising the amount-mismatch guard). ⚠️ It is the only place the "customer paid" decision comes from an unauthenticated request — never enable it where real orders exist.

## Notifications (`src/server/notifications/index.ts`)

- Interfaces `EmailProvider`/`SmsProvider`. Drivers chosen by `NOTIFICATIONS_EMAIL_DRIVER` / `_SMS_DRIVER`: `console` (logs `[email:console] → …`) works; `resend`/`termii` classes **throw "not implemented"**.
- Triggers: `notifyOrderConfirmed` (after payment confirmed; includes a `/track?order=…&email=…` link) and `notifyOrderStatus` (every admin status change). Both use `Promise.allSettled`, so a failing driver is **silently swallowed** — setting a stub driver means customers get nothing and nothing errors.
- Staff-invite links are not emailed at all (shown to the admin to copy).
- To implement: fill in `ResendEmailProvider.send` / `TermiiSmsProvider.send` (use the `*_API_KEY` env vars, sender `RESEND_FROM` / `TERMII_SENDER_ID`), normalise phone numbers to E.164 (`+234…`; the checkout only validates a loose pattern), add tests.

## Storage (`src/server/storage`)

`StorageProvider { put, delete, publicUrl }`; `LocalStorageProvider` writes `public/uploads/<prefix>/<uuid>-<name>` (path-traversal guarded on delete). `getStorage()` falls back to local with a warning if `STORAGE_DRIVER=s3`. **Nothing calls it** — there is no upload endpoint or admin file input; products use a plain `imageUrl` text field. Vercel's filesystem is read-only/ephemeral, so uploads need the S3 driver (or similar) before they can work in production. `next.config.mjs` only allow-lists a remote image host if `S3_PUBLIC_HOST` is set.
