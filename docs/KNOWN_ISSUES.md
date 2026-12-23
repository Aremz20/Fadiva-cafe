# Known issues and limits

Last reviewed: 22 December 2026. The problems listed here at the previous handover are fixed; what changed is in [HANDOVER.md](HANDOVER.md).

## Must be settled before launch

| Issue | Why it matters | What to do |
|---|---|---|
| Monnify card, USSD and refunds, and all of OPay, untested against the real sandboxes | Monnify transfers are proven. OPay is switched off by having no keys | Gate 4 in [PRODUCTION_READINESS.md](PRODUCTION_READINESS.md) |
| Monnify does not sign sandbox webhooks | In sandbox, an unsigned webhook is accepted as a hint to go and check. In live, unsigned ones are rejected. Either way only Monnify's own answer marks an order paid | Confirm live webhooks are signed during the first live payment |
| Email, text messages and photo storage never used with real accounts | No accounts exist yet | Smoke checklist in [DEPLOYMENT.md](DEPLOYMENT.md) |
| Placeholder content | Products, prices and the pickup address in the seed are invented | The owner fills in the real ones; the seed cannot run in production |
| Policy pages are drafts | They describe what the site does but are not legal advice | Review; resolve every "Owner to confirm" |

## Limits by design

- **Refunds are sent from the provider's dashboard**, then recorded on the order with a reference. The site does not move money back.
- **One payment settles the whole order.** Part payments and splitting between providers are not supported.
- **WhatsApp orders depend on an attendant.** The customer's message opens the chat; staff confirm in the dashboard. The site neither reads nor sends WhatsApp messages.
- **Delivery fees are typed in by staff** for each order (or one flat fee, by setting). There are no zones and no address check.
- **Pickup times have no limit** on how many orders share a slot.
- **No two-step sign-in for staff.** Passwords must be 10 or more characters and common ones are refused.
- **Session list:** changing a password or removing access signs a person out everywhere at once. There is no list of devices.
- **Audit log** is recorded but has no screen; read it with `npm run prisma:studio`.
- **CSV files** contain customer details. Treat downloads accordingly.

## Technical debt

- `next-auth` is still a beta release (v5). Upgrade when it is final.
- Prisma settings in `package.json` must move to `prisma.config.ts` before Prisma 7. This is the warning printed by every Prisma command.
- `next lint` goes away in Next.js 16; switch to the ESLint command line then.
- Unused tables remain from the first design (`Account`, `Session`, `VerificationToken`, `Address`, `DeliveryZone`, some `Settings` columns). They are harmless and were left because removing them is destructive.
- The reports page loads a charting library of about 100 kB. Only staff load it.
- `package.json` pins newer versions of `postcss`, `sharp`, `effect` and `deepmerge-ts` than their parents ask for, to close known vulnerabilities. Drop each pin once its parent catches up.
- Vercel Schedules is a beta feature. If it changes, any scheduler that can send a GET request with the `CRON_SECRET` header will do.
