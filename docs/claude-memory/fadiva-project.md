---
name: fadiva-project
description: Fadiva — Next.js supermarket/café/restaurant site; stack, DB, run commands
metadata:
  type: project
---

**Fadiva** — one brand spanning a supermarket, café and restaurant, with a single mixed cart, guest checkout, Nigerian payments (OPay + Moniepoint/Monnify) and a role-gated `/admin` dashboard.

- Project dir: `/Users/aremufaysal/Fadiva Website` (was `first_ambition_corporate_website`; renamed at the owner's request — no "first ambition" branding anywhere).
- Stack: Next.js 15 App Router, TypeScript, Tailwind, PostgreSQL + Prisma, Auth.js v5 (staff-only).
- All money is **integer kobo**; see `src/lib/money.ts`. Formatted `₦1,234.00`.
- Local Postgres: Homebrew `postgresql@16` running; `DATABASE_URL=postgresql://fadiva:fadiva@localhost:5432/fadiva`. Path: `/opt/homebrew/opt/postgresql@16/bin`.
- Run: `npm run dev` · migrate `npm run prisma:migrate` · seed `npm run db:seed` · `npm run smoke:payment` (full payment pipeline) · `npm run seed:demo-orders`.
- Payments: `PAYMENTS_MOCK=1` in `.env` simulates the hosted checkout locally (no real OPay/Monnify creds yet). `PAYMENT_ENV=sandbox`. See README §6 for sandbox→live.
- Admin seed logins: `admin@fadiva.example` / `ChangeMe!Admin1` (ADMIN); `stock@fadiva.example` / `ChangeMe!Staff1` (STAFF, supermarket-scoped).
- Product images: `ProductImage` shows a real photo (`imageUrl`) or a keyword-matched brand SVG illustration. Real catalogs (café "Delight Menu" prices, supermarket products) are still placeholder — seed data.

Related: [[fadiva-guest-checkout]]
