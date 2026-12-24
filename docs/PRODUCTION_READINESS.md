# Production readiness

Last reviewed: 22 December 2026.

**Verdict: deployed for testing at https://fadiva-cafe.vercel.app, on the developer's own Vercel (free plan). It is not ready to take real money until the gates below are passed.** The test site has no payment keys and no live credential has been used. It moves to the company's Vercel before launch.

## Gates before real customers

| # | Gate | Who | State |
|---|---|---|---|
| 1 | Code pushed, tested on GitHub and merged | Developer | **Done**, 22 December 2026 |
| 2 | Hosting, database, storage and email accounts created | Owner (costs money) | Test hosting and database exist. Company accounts waiting |
| 3 | Staging deployment passes the smoke checklist in [DEPLOYMENT.md](DEPLOYMENT.md) | Developer | Started. Needs an administrator, products, a WhatsApp number and R2 |
| 4 | Real **sandbox** payments through Monnify: success, abandoned, declined card, card, wrong amount and webhook **done 23 December 2026**; USSD and a finished refund still to do. OPay is not used at launch (H25) | Developer, with the owner's sandbox keys | Blocked by 3 |
| 5 | Placeholder catalogue, prices, address, hours and contacts replaced | Owner | Waiting |
| 6 | Policy pages reviewed by a lawyer, and their blanks filled in | Owner | Reviewed, as reported on 22 December 2026. Blanks waiting for the owner's answers |
| 7 | Owner signs off the sandbox results in writing | Owner | Blocked by 4 |
| 8 | One small live payment per provider, checked to the kobo and refunded | Owner and developer | Blocked by 7 |

## What the owner has to provide

| Item | Exactly what is needed | Where it goes |
|---|---|---|
| WhatsApp Business number | The official number with country code, digits only (`234…`) | `WHATSAPP_ORDER_NUMBER` in Vercel. Blank hides the button |
| Catalogue and prices | Name, category, price, pack size and stock count for each supermarket item | Admin → Catalog |
| Café, bakery and restaurant menus | Dishes, prices, and each choice with its extra cost | Admin → Catalog → Options |
| Address and contacts | Street address, phone, support email | Admin → Settings |
| Opening and pickup hours | Hours for each day, notice needed for pickup | Admin → Settings |
| Product photos | Square, 1000 px or more. Drawings are shown until then | Admin → Catalog → a product → Upload photo |
| Registered business details | Registered name and RC number | Admin → Settings |
| Policy decisions | The points marked "Owner to confirm" on `/privacy`, `/terms`, `/delivery`, `/refunds` | Tell the developer; the wording is in those pages |
| Payment keys | Monnify, from **Fadiva's own** account (its name shows to customers): API key, secret key, contract code. **Sandbox first**, live only after sign-off | Vercel, never email or chat |
| Accounts | Vercel Pro, Prisma Postgres, Cloudflare R2, Resend, Termii (optional), Sentry (optional) | See [DEPLOYMENT.md](DEPLOYMENT.md) |
| Domain | Access to the Namecheap account | DNS records in DEPLOYMENT.md |

Settings and catalogue problems are flagged inside the dashboard: **Admin → Settings → What's connected** shows each missing service, and a notice lists every detail customers still see as "to be confirmed".

## Business decisions to confirm

These have a working default. Changing them is quick.

1. **Bank transfer recording is off.** The brief says an order becomes paid only after the provider confirms it. An administrator can tick "Let administrators mark a WhatsApp order as paid by bank transfer" in Settings. That is a deliberate exception: it needs a bank reference, the exact amount, and is logged against the person's name.
2. **Mixed orders** (say, café and supermarket items) can only be moved along by an administrator or someone who has every section in the order.
3. **How long stock is held:** 60 minutes for online orders. WhatsApp orders hold nothing until an attendant confirms, then 12 hours to pay. Unconfirmed WhatsApp orders lapse after 24 hours.
4. **Fees:** delivery priced by location on WhatsApp (staff enter it when confirming), and ₦200 packaging on orders with food, both editable in Settings.

## What was verified, and how

| Area | Evidence |
|---|---|
| Unit and integration tests | 229 pass (144 unit, 85 against a real Postgres) |
| Browser journeys | 21 pass on a phone size and 21 on desktop |
| Tests catch real faults | Six critical checks were broken on purpose; tests failed each time |
| Production build | Builds, starts, serves with its security policy and no console errors. Refuses to build or start with mock payments on |
| Launch rehearsal | Empty database → first administrator by one-time link → category, product and pickup location created in the dashboard → customer order placed |
| Migration | Run on a database holding old paid, unpaid, completed and cancelled orders and negative stock. No row or naira lost |
| Database outage | Customers see a plain apology page; `/api/health` answers 503 |
| Accessibility | Automated WCAG 2.1 AA checks pass on 31 pages at both sizes. No manual screen-reader test |
| Dependencies | `npm audit`: 0 known vulnerabilities (27 before) |

## What was not verified

- Monnify USSD and a completed refund on its real sandbox (transfers and cards were proven on 23 December 2026), and anything at all on OPay's.
- Real delivery by Resend or Termii, and real uploads to Cloudflare R2. No accounts exist yet. Requests are tested against stand-ins.
- The 15-minute schedule on Vercel. The deployment and the CI workflow have both run successfully.
- Real phones, Safari and Firefox. Testing used Chrome at phone and desktop sizes.
- Load testing.
