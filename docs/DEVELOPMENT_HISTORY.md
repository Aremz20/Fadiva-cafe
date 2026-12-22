# Development history

The whole application was built in a single extended Claude Code session on **2026-08-30**, step by step, with a checkpoint after each step. Git history mirrors that. Later sessions (Oct–Dec 2026) were short: restarting the server, a go-live gap review, and this handover.

## Commit timeline (`git log`, oldest first)

| Commit | Step | What landed |
|---|---|---|
| `4163330` | Scaffold | Next 15/TS/Tailwind, design tokens, `.env.example`, full Prisma schema, `money.ts`, `order-total.ts`, payment types/providers, 30 tests |
| `628f23d` | Foundations | Storage + notification abstractions, seed script, UI kit, cart store |
| `bfac9d2` | **Step 3** | Storefront browsing (home, section pages, product detail), unified cart |
| `4fff666` | **Step 4** | Delivery/pickup checkout, server re-pricing, `PENDING_PAYMENT` orders, pickup slot generation |
| `2c8ba87` | DB | Local Postgres, init migration, seed run |
| `a3a6a4b` | **Step 5** | Payment pipeline + OPay; mock provider; return page; `smoke:payment` |
| `8a8bc67` | **Step 6** | Monnify end-to-end (mock), amount-tamper rejection, 31 tests |
| `2b49219` | **Step 7** | Admin: auth, dashboard, orders, catalog, inventory, payments + CSV, reports, staff, settings |
| `a7eacb3` | Change | **Guest checkout** — customer accounts removed; `/track` + reorder; login staff-only |
| `e35b241` | **Step 8** | README, polish |
| `f5ce833` | Fix | Staff-invite flow `/join`; customers aggregated by email (`CustomerNote` migration) — found during admin walkthrough |
| `ad56dbc` | Visual | Item illustrations (`ProductImage`), animated café hero, favicon |
| `e5d80f5` | Fix | Illustration keyword ordering (banana bread, chicken pie, fruit juice) |
| *(handover commit)* | Handover | `CLAUDE.md`, `docs/`, `.env.example` tags, README/comment fixes |

Planned "Step 9" (switch to live payments) was **deliberately not done**: it requires owner sign-off after real sandbox testing.

## Conversation timeline (owner interactions that shaped the work)

1. **Brief** (very large): Next.js + Prisma + Postgres site for Fadiva with 3 sections, mixed cart, delivery/pickup, OPay + Monnify with webhook verification, full admin, tests, README, 9-step build order; "confirm the plan and ask questions first".
2. **Answers:** hosting "Namecheap + Vercel"; payments "placeholders for now"; fulfilment "flat delivery fee for now"; scope "full build (steps 1–8)"; delivery "checkpoint after each step"; images "generated SVG art".
3. Mid-build: owner approved installing local Postgres for a live preview.
4. After step 8: *"There is no need for the customer to create an account upon payment — they just need to input their email."* → guest-only pivot (P2).
5. "Run through the full admin dashboard in the browser" → walkthrough; found/fixed the broken invite link and empty customers page.
6. "Update all items with fitting images, a live café background, rename the directory (no 'first ambition'), use the Fadiva logo" → `ProductImage`, `CafeBackdrop`, favicon, directory rename.
7. Preview-server housekeeping (`launch.json`, restarts); "what's left to go live?" → the gap list now captured in ROADMAP/KNOWN_ISSUES.
8. This handover.

## Notable problems encountered & resolutions

| Problem | Resolution (and lesson) |
|---|---|
| npm 11 skipped dependency install scripts → no Prisma engine/esbuild | `npm approve-scripts …`; recorded in `package.json#allowScripts`. |
| Vitest/`tsx` crash on `server-only` | Vitest alias stub; scripts use `--conditions=react-server`. |
| Mock payment stayed "pending" | (1) mock `verify()` looked up by the wrong id (providerTransactionId vs reference); (2) orchestrator overwrote the field the mock used to store its decision. Fixed by reading the latest `PaymentWebhookEvent`. |
| Smoke test couldn't test amount mismatch | Added mock `underpay` decision. |
| Noisy Prisma P2002 logs on duplicate webhooks | check-then-create (keeping catch for races). |
| Dev site went unstyled/500 after `next build` | Shared `.next` with running dev server → documented gotcha. |
| Product options keyword → wrong glyphs ("Fruit Juice" category matched produce) | Reordered regex rules; beverage/prepared dishes before generic produce. |
| Browser pane clicks hit stale coordinates / scroll timeouts | Tool quirk; used coordinate clicks after screenshots, taller viewports. |
| Removing `/register` broke staff-invite links | New `/join` page. |
| Directory renamed mid-session broke the preview tooling's path binding | Moved the project into the tool-managed working directory (`Fadiva Website`). |

## State at the first handover (August 2026)

Feature-complete on a simulated stack, 31 unit tests, never deployed.

## Production hardening (December 2026)

A full audit against the running code, then fixes, on branch `production-readiness`. What was found and changed: [HANDOVER.md](HANDOVER.md). Two lessons worth keeping:

- **The admin guard had never run.** `middleware.ts` sat in the project root while the app lives in `src/`, so Next.js ignored it, and the docs described a protection that did not exist. It came to light only when the headers of a real production build were inspected. Test that a protection is active, not that its code exists.
- **Reading the providers' documentation closely found bugs that the simulated provider could not**, such as OPay's signature method and Monnify's amounts arriving as text. A simulator repeats its author's assumptions.
