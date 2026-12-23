# Integrations

| Service | Code | State |
|---|---|---|
| OPay | `src/server/payments/opay.ts` | Written to the published docs. **Never run against a real account** |
| Moniepoint (Monnify) | `src/server/payments/monnify.ts` | The same |
| Simulated payments | `src/server/payments/mock.ts` | Local only |
| WhatsApp | `src/lib/whatsapp.ts` | A `wa.me` link. Needs no account beyond the phone number |
| Resend, Termii | `src/server/notifications/` | Tested against stand-ins. No account yet |
| Cloudflare R2 | `src/server/storage/s3.ts` | The same |
| Sentry | `src/instrumentation*.ts`, `src/lib/sentry.ts` | Off until a DSN is set |

## Payments

Checkout talks only to the `PaymentProvider` interface (`types.ts`): `initiate`, `verify`, `handleWebhook`. Only `service.ts` writes payments to the database. Each attempt gets a new reference and its own `PaymentTransaction`; one attempt per provider can be open at a time.

### OPay

- Create: `POST /api/v1/international/cashier/create`, public key as bearer token. Amounts in kobo.
- Status: `POST /api/v1/international/cashier/status`, signed with HMAC-SHA512 using the private key. Uses our reference.
- Webhook: HMAC-**SHA3**-512 over a fixed text template, not over the JSON.
- Sandbox address for Nigeria: `testapi.opaycheckout.com`.

### Monnify

- Token from `/api/v1/auth/login`, reused until shortly before it expires.
- Amounts are in **naira**, converted only inside this file. Its status answer gives amounts as text.
- Webhook: `monnify-signature`, HMAC-SHA512 of the raw body. Sandbox sends none, so sandbox alone accepts an unsigned one, as a prompt to check.
- Register the webhook by hand in the Monnify dashboard.
- It appends `?paymentReference=…` to our return address even though that already has a query. `returnReference()` allows for it.

### Checked on Monnify's sandbox, 23 December 2026 (test site)

- [x] Sign-in with the keys, and checkout for the exact order total
- [x] Bank transfer: order confirmed on return, and by webhook alone with the browser closed
- [x] Backing out returns to the order, and paying again works
- [x] A ₦500 transfer for a ₦1,400 order: Monnify kept it pending with ₦0 received, and the order stayed unpaid

- [x] Card: a declined card leaves the order unpaid, and a second card then works. Monnify refuses every further card on the same page ("Duplicate transaction"), so paying again opens a new page
- [ ] USSD: the developer's test account answers "USSD provider not configured". Check it on Fadiva's own account, and ask Monnify to enable it or drop it from `paymentMethods`
- [ ] Refund: accepted by the API (`FDV-TEST-REFUND-1`, order FDV-20261223-983BC), still pending when last checked. Staff send refunds in Monnify's dashboard and record them here. Monnify has to enable refunds on the live account, and the refund webhook has its own address field

Not yet: card with OTP or 3DS, expiry, and anything on OPay.

### To check with real sandbox keys

- [ ] A successful payment by each method: card, transfer, USSD
- [ ] Failed, abandoned and expired payments
- [ ] A bank transfer of the wrong amount: the order must stay unpaid and be flagged
- [ ] The webhook arriving before and after the customer returns, and twice
- [ ] The amount in Admin → Payments equals the provider's dashboard
- [ ] A refund made at the provider: does a webhook arrive, and is it shown?

Save the real webhook bodies, with personal details removed, as test fixtures.

## Messages

| When | Customer | Shop |
|---|---|---|
| Payment confirmed | Email and text | Email to the addresses in Settings |
| WhatsApp order placed | Email | Email |
| WhatsApp order confirmed | Email with the payment link. The attendant can also copy the link into the chat | – |
| Order moves on | Email, plus a text when it is out for delivery or ready to collect. "Packed" is internal and sends nothing | – |
| Staff invited or password reset | Email with the link | – |

Every message is recorded with its result and shown on the order. A failure never blocks an order.
