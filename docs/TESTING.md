# Testing

## Automated tests (Vitest, `npm test`) — 31 tests, all passing at handover

| File | Tests | Covers |
|---|---|---|
| `tests/money.test.ts` | 12 | `nairaToKobo` (float artefacts, non-finite), `koboToNaira`, `formatNaira` (symbol/decimals/separators/negatives/zero), `sumKobo`, integer-kobo guards |
| `tests/order-total.test.ts` | 8 | line/section subtotals; packaging fee once & only with food; delivery fee only for delivery; discount clamp (never negative total); discount-before-fees; invalid qty/non-integer/negative fees rejected |
| `tests/payments.test.ts` | 11 | `util` (₦↔kobo, `amountMatches` tolerance/null); provider `isConfigured`; **OPay** webhook (valid signature, tampered body, wrong key, status mapping); **Monnify** webhook (valid signature + ₦→kobo, wrong key, tampered amount, status mapping) |

Config: `vitest.config.ts` (node env, `@` alias, `server-only` aliased to `tests/stubs/empty.ts`, `tests/setup.ts` injects fake env from `tests/helpers/env.ts`). Coverage config exists for `src/lib/**` and `src/server/payments/**` (run `npx vitest run --coverage` — needs `@vitest/coverage-v8`, **not installed**).

## Integration smoke test — `npm run smoke:payment` (`scripts/smoke-payment.ts`)

Runs against the **real local database** with the mock provider. For **OPAY and MONNIFY** it: creates a pickup order via `createPendingOrder` → `initiatePaymentForOrder` → sends the success webhook twice → re-confirms via the return-page path, then asserts: checkout URL issued · first webhook `paid` · second `deduped` · re-confirm `already_paid` · order `RECEIVED` · `paidAt` set · `paymentMethod` · transaction `PAID` · `amountPaidKobo` = order total · tracked supermarket stock −1 · exactly one `RECEIVED` status event. Then an **underpayment** case (`decision:'underpay'`) must end `amount_mismatch` with the order still `PENDING_PAYMENT`. It deletes its own rows afterwards (it also wipes **all** `PaymentWebhookEvent` and `AuditLog` rows — don't run it against a database you care about).

Expected final line: `SMOKE PASS`.

## Manual testing performed (browser, local)

Home/section/product pages; add-to-cart; 3-step checkout (delivery and pickup); order creation; payment via mock for both providers; confirmation; `/track`; admin login as ADMIN and as section-scoped STAFF; dashboard, orders + status workflow, catalog edit (price change persisted), options editor, inventory adjustment, bulk prices, payments + CSV export (fetched with session), reports chart, staff invite → `/join` acceptance, customers + notes, settings save, RBAC denials (STAFF → `/admin/catalog/cafe` = 404, `/admin/settings` → redirect). Mobile-width layouts were what was mostly viewed; desktop checked for home/catalog/admin.

## Not tested (gaps)

- **Real OPay/Monnify** requests, signatures and webhooks (the biggest gap).
- Browser E2E (no Playwright/Cypress), visual regression, cross-browser, real-device mobile.
- Server actions & Prisma queries in isolation (only via the smoke test and manual use); admin RBAC has no automated test.
- `createPendingOrder` validation branches (stock, options, slots), `generatePickupSlots`, `nextStatuses`, CSV export, rate limiter, `product-art` keyword matching.
- Accessibility audit (axe/Lighthouse), performance/Core Web Vitals, load/concurrency (oversell race), timezone behaviour.
- No CI runs any of the above.

## Recommended additions (priority)

1. Unit tests for `createPendingOrder` (DB-backed integration test with a test schema) and `generatePickupSlots` (with fixed `now` and an explicit timezone).
2. Provider tests using recorded real sandbox fixtures once available.
3. Playwright happy-path: browse → cart → checkout → mock pay → confirmation → admin sees order.
4. GitHub Actions: `typecheck`, `test`, `lint`, `build` on every PR (+ a Postgres service container for the smoke test).
