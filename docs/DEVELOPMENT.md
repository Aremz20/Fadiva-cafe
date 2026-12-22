# Development guide

## Prerequisites

- Node.js 22 (the version tests and hosting use), npm (lockfile: `package-lock.json` — use npm, not pnpm/yarn)
- PostgreSQL 14+ (built against 16)
- macOS/Linux shell. (Original machine: macOS, project path **contains a space** — quote paths.)

## 1. Database

**Homebrew (what the original machine used):**
```bash
brew install postgresql@16 && brew services start postgresql@16
export PATH="/opt/homebrew/opt/postgresql@16/bin:$PATH"
createdb fadiva
psql -d fadiva -c "CREATE ROLE fadiva LOGIN PASSWORD 'fadiva' CREATEDB;"
psql -d fadiva -c "GRANT ALL ON SCHEMA public TO fadiva; ALTER DATABASE fadiva OWNER TO fadiva;"
```
**Docker:**
```bash
docker run --name fadiva-pg -e POSTGRES_USER=fadiva -e POSTGRES_PASSWORD=fadiva \
  -e POSTGRES_DB=fadiva -p 5432:5432 -d postgres:16
```
`CREATEDB` is required on the role because `prisma migrate dev` makes a shadow database (error `P3014` otherwise).

## 2. Install & configure

```bash
npm ci
cp .env.example .env      # works as it is for local development
```
npm 11 blocks lifecycle scripts by default; approvals are recorded in `package.json#allowScripts`. If Prisma/esbuild binaries are missing after install: `npm approve-scripts prisma @prisma/client @prisma/engines esbuild unrs-resolver` then `npx prisma generate`.

## 3. Migrate, seed, run

```bash
npm run prisma:deploy           # applies migrations
npm run db:seed                 # idempotent
npm run dev                     # http://localhost:3000
```
Optional demo data for the dashboard/reports: `npm run seed:demo-orders` (adds 3 *paid* orders each run).

Logins after seeding: `admin@fadiva.example` / `ChangeMe!Admin1` (ADMIN), `stock@fadiva.example` / `ChangeMe!Staff1` (STAFF – Supermarket). Sign in at `/login`.

## 4. Everyday commands

| Command | Notes |
|---|---|
| `npm run typecheck` | `tsc --noEmit`, strict + `noUncheckedIndexedAccess` |
| `npm run check` | Typecheck, lint and all Vitest tests |
| `npm test` / `npm run test:watch` | Vitest. Integration tests need `TEST_DATABASE_URL` |
| `npm run test:e2e` | Browser tests; stop `npm run dev` first |
| `npm run admin:create -- you@example.com` | One-time administrator link |
| `npm run lint` | `next lint` (also run during `next build`; lint errors fail the build) |
| `npm run build` / `start` | `prisma generate && next build` |
| `npm run format` | Prettier + tailwind plugin |
| `npm run smoke:payment` | needs DB + `PAYMENTS_MOCK=1`; creates then **cleans up** its own orders |
| `npm run prisma:studio` | DB browser |

Claude Code users: `/verify` runs typecheck + tests + smoke.

## 5. Trying the whole flow locally (no provider credentials)

1. `PAYMENTS_MOCK="1"` in `.env`, restart dev.
2. Add items → Checkout → place order → choose OPay or Moniepoint → on the **simulated checkout** click *Pay successfully* → the order page says "Order confirmed"; it is `RECEIVED` in `/admin/orders`.
3. *Simulate failed payment*, *Simulate wrong amount* and *Abandon* exercise the failure branches.
4. For WhatsApp checkout, set `WHATSAPP_ORDER_NUMBER` to a number of your own.

## 6. Code style & patterns

See [CLAUDE.md](../CLAUDE.md) "Conventions". Short version: Server Components for reads, Server Actions + Zod for writes, authorise inside actions, money in kobo, `import 'server-only'` in server modules, semantic Tailwind tokens (no raw hex in components), `cn()` for classes.

New admin page checklist: folder under `src/app/admin/<area>/`, `page.tsx` (RSC, `dynamic='force-dynamic'`), `actions.ts` with `requireStaff/Admin` + Zod, add the link to `ADMIN_NAV` (`src/server/admin/access.ts`), add queries to `src/server/admin/`.

New env var: see [ENVIRONMENT_VARIABLES.md](ENVIRONMENT_VARIABLES.md#adding-a-variable).

New migration: edit `schema.prisma` → `npm run prisma:migrate -- --name <what>` → commit `prisma/migrations/*`. Never edit applied migrations.

## 7. Troubleshooting (all of these happened)

| Symptom | Cause / fix |
|---|---|
| Dev site unstyled, 500s, "Failed to load resource 404/500" | You ran `next build` while `next dev` was running (shared `.next`). Stop dev → `rm -rf .next` → restart. |
| `Error: This module cannot be imported from a Client Component module` when running a script with `tsx` | `server-only` guard. Run scripts as `node --conditions=react-server --import tsx scripts/x.ts` (see `package.json` scripts). In Vitest it is aliased to a stub. |
| `Invalid environment variables` on boot | Fix the listed fields (see ENVIRONMENT_VARIABLES.md). `PAYMENTS_MOCK` accepts only `0`/`1`. |
| `Can't reach database server at localhost:5432` | Start Postgres (`brew services start postgresql@16`). |
| `P3014 … could not create the shadow database` | `ALTER ROLE fadiva CREATEDB;` |
| `prisma validate/migrate` → env var not found | `DIRECT_DATABASE_URL` missing. |
| No "Pay online" button at checkout | No keys and `PAYMENTS_MOCK` off. Turn mock on locally, or add sandbox keys. |
| "Refusing to start with an unsafe production configuration" | Working as intended. Fix each point it lists. To try a production build locally: `PAYMENTS_MOCK=0 AUTH_SECRET="$(openssl rand -base64 32)" npm run build` |
| Middleware does nothing | It must be `src/middleware.ts`. Next.js ignores one in the project root when the app is in `src/`. The build output must list "ƒ Middleware" |
| A missing page answers 200 instead of 404 | A `loading.tsx` above it started the answer too early. Keep it next to the page it belongs to |
| A form empties itself after an error | Use `useFormAction` (or `ActionForm`), not `useActionState` directly |
| "Payment still processing" after clicking Pay on the mock page | Historical bug (fixed). If it recurs, check `PaymentWebhookEvent` rows and that `MockPaymentProvider.verify` finds the event (`rawPayload.reference`). |
| Cart click does nothing right after page load | Hydration not finished; wait a moment. |
| Prisma warning `package.json#prisma is deprecated` | Harmless on Prisma 6; migrate seed config to `prisma.config.ts` before Prisma 7. |
| `npm warn allow-scripts … fsevents` during `npm ci` | Harmless (optional macOS file-watcher install script not in `allowScripts`). The install still works. |
| Port 3000 busy | `lsof -ti:3000 \| xargs kill` (only if it's your own dev server). |

## 8. Resetting local data

```bash
npx prisma migrate reset     # DROPS ALL DATA in the DB in DATABASE_URL, re-applies migrations, re-seeds. Local only!
```
