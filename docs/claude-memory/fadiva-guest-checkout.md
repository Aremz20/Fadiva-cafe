---
name: fadiva-guest-checkout
description: Fadiva customers never create accounts — guest checkout with email only
metadata: 
  node_type: memory
  type: project
  originSessionId: efca6db0-43c2-49d4-a755-36a592a7506e
  modified: 2026-08-30T03:59:05.133Z
---

Fadiva (the supermarket/café/restaurant site in this repo) has **no customer accounts**. Customers check out as guests with name + email + phone only; orders store `guestEmail`/`guestPhone` on the `Order` row.

**Why:** The owner explicitly said customers "just need to input their email" — no registration friction, most traffic is mobile Nigerian users.

**How to apply:**
- Do not add customer sign-up / login / `/account` flows.
- Order status + reorder is via `/track` (order number + email lookup), not a logged-in area.
- `/login` and NextAuth are **staff/admin only**; `middleware.ts` guards `/admin` only.
- `Auth.js` Google provider code exists but stays inert (no env creds) — leave it, don't surface it.
