# Database

PostgreSQL via Prisma 6. Source of truth: [`prisma/schema.prisma`](../prisma/schema.prisma) (539 lines). Migrations: `prisma/migrations/` — `20260830032046_init`, `20260830041730_customer_notes`.

## Conventions

- **All money is `Int` kobo** (₦1 = 100). Columns: `priceKobo`, `priceDeltaKobo`, `unitPriceKobo`, `optionsTotalKobo`, `lineTotalKobo`, `subtotalKobo`, `packagingFeeKobo`, `deliveryFeeKobo`, `discountKobo`, `totalKobo`, `amountKobo`, `amountPaidKobo`, `packagingFeeKobo`/`deliveryFeeFlatKobo` on `Settings`. Never store floats.
- IDs are `cuid()` strings. Timestamps `createdAt/updatedAt` on most models.
- `Prisma` uses `url = DATABASE_URL` **and** `directUrl = DIRECT_DATABASE_URL` (both must be set, even locally — set them equal if you have no pooler).
- Order lines **snapshot** name/price/options (`OrderItem.nameSnapshot`, `unitPriceKobo`, `selectedOptions` JSON) so later catalog edits never rewrite history; `productId` is `SetNull` on product delete.

## Enums

`Section` SUPERMARKET·CAFE·RESTAURANT · `Role` CUSTOMER·STAFF·ADMIN · `UnitType` UNIT·PACK·BUNDLE·CRATE·KG·G·L·ML · `FulfillmentType` DELIVERY·PICKUP · `OrderStatus` PENDING_PAYMENT·RECEIVED·PREPARING·READY·OUT_FOR_DELIVERY·READY_FOR_PICKUP·COMPLETED·CANCELLED · `PaymentProviderKind` OPAY·MONNIFY · `PaymentEnv` SANDBOX·LIVE · `PaymentStatus` INITIATED·PENDING·PAID·FAILED·ABANDONED·REFUND_REQUESTED·REFUNDED·VOIDED · `InventoryReason` RESTOCK·SALE·ADJUSTMENT·DAMAGE·RETURN·RECOUNT.

> `Role.CUSTOMER` exists only as the "not staff" value (new/revoked users). No customer ever logs in.

## Models

### Catalog
| Model | Purpose / key fields | Constraints |
|---|---|---|
| `Category` | `section`, `name`, `slug`, `sortOrder`, `isActive` | unique `[section, slug]` |
| `Product` | One model for **all three sections**. Common: `section`, `categoryId`, `name`, `slug`, `description`, `imageUrl`, `priceKobo`, `isAvailable`, `isFeatured`, `sortOrder`. Supermarket-only (nullable/default): `sku`, `barcode`, `unitType`, `packSize`, `trackInventory`, `stockOnHand`, `lowStockThreshold` | unique `[section, slug]`, unique `sku` |
| `ProductOption` | Choice group on a product: `name`, `required`, `minSelect`, `maxSelect`, `sortOrder` | cascade from Product |
| `ProductOptionValue` | `label`, `priceDeltaKobo`, `isDefault`, `isAvailable`, `sortOrder` | cascade from Option |

### Orders & payments
| Model | Purpose / key fields |
|---|---|
| `Order` | `orderNumber` (unique, `FDV-YYYYMMDD-NNNN`, per-day sequence), `customerName`, `guestEmail`, `guestPhone`, `userId?` (always null in practice), `fulfillmentType`, `status`, delivery snapshot (`deliveryLine1/2/City/Area/Landmark/Phone`), `pickupLocationId?`, `pickupSlot?`, money breakdown, `containsFood`, `sectionSubtotals` (JSON `{SUPERMARKET,CAFE,RESTAURANT}`), `customerNote`, `paymentMethod?`, `paidAt?`, `placedAt` |
| `OrderItem` | snapshot of each line (see above) + `section` |
| `OrderStatusEvent` | timeline: `status`, `note`, `actorId?` |
| `PaymentTransaction` | **audit/reconciliation ledger** separate from Order. `provider`, `environment`, `status`, `providerReference` (our ref, unique per provider; format `FDV-<orderNumber>-<PROVIDER>` e.g. `FDV-FDV-20260830-0001-OPAY`), `providerTransactionId?`, `amountKobo` (asked) vs `amountPaidKobo` (reported), `checkoutUrl`, `rawInitiateResponse`, `rawVerifyResponse` |
| `PaymentWebhookEvent` | idempotency + audit: unique `[provider, eventId]`, `signatureValid`, `payloadHash`, `processedAt?`, `rawPayload` |
| `InventoryLog` | stock ledger: signed `change`, `reason`, `resultingStock`, `orderId?`, `actorId?` |

### Fulfilment & config
| Model | Notes |
|---|---|
| `PickupLocation` | `name`, address, `openingHours` JSON (`{mon:{open:"08:00",close:"20:00"}, …, sun:null}`), `slotIntervalMinutes` (30), `leadTimeMinutes` (45), `isActive` |
| `Settings` | **singleton, `id = "singleton"`**: business info, `packagingFeeKobo` (20000), `deliveryFeeFlatKobo` (150000), `deliveryEnabled`, `pickupEnabled`, `pricesSubjectToChangeNote` |
| `CustomerNote` | internal note keyed by customer **email** (guests have no User row) |
| `AuditLog` | `action`, `entity`, `entityId`, `meta` JSON, `actorId?` — written on payment confirm, status change, product/price/inventory/settings/staff changes. No UI. |

### Users
| Model | Notes |
|---|---|
| `User` | **staff/admin accounts** (`email` unique, `passwordHash` bcrypt, `role`, `sectionScopes Section[]`). |
| `StaffInvite` | `token` unique (24-byte hex), `role`, `sectionScopes`, `expiresAt` (+7 days), `acceptedAt?` |

## ⚠️ Schema that exists but is UNUSED (verified by grep at handover)

| Item | Why it exists | Status |
|---|---|---|
| `Account`, `Session`, `VerificationToken` | Auth.js Prisma-adapter tables | **Unused** — Auth.js runs JWT-only with no adapter (`@auth/prisma-adapter` is an unused dependency). |
| `Address` (+ `Order.deliveryAddressId`) | Saved customer addresses | **Unused** — no customer accounts. |
| `DeliveryZone` | Zone-based delivery fees | **Unused** — flat fee decided. |
| `User.adminNotes` | Customer notes | **Unused** — superseded by `CustomerNote`. |
| `Settings.serviceChargePercent`, `taxPercent`, `activePaymentProviders`, `paymentEnvDisplay` | Brief mentioned tax/service charge & provider toggles | **Unused**. |
| `Order.userId`, `discountKobo` | Future/optional | Always null / always 0 today (`calculateOrderTotal` supports discounts; nothing sets one). |
| `Product.barcode`, `sortOrder` | Catalog | Stored/edited but not used for lookup/ordering beyond default sorts. |
| `PaymentStatus.REFUNDED` | — | Never set by code. |

Leave them or remove them in a deliberate migration — don't assume they work.

## Seed (`prisma/seed.ts`, idempotent upserts)

`Settings` singleton · admin `admin@fadiva.example` + staff `stock@fadiva.example` (Supermarket scope) · one placeholder `PickupLocation` ("Fadiva Store", "123 Placeholder Avenue, Lagos", Mon–Sat open, Sun 11:00–18:00) · **23 placeholder products**: Supermarket (4 categories, 8 products with stock/thresholds; Toilet Roll deliberately under threshold), Café (5 categories, 7 products; Tea has a Sweetness option), Restaurant (5 categories, 8 products; Yam with Sauce and Grilled Chicken have options). **All names and prices are placeholders** pending the owner's real "Delight Menu" and supermarket catalog.

## Operations

```bash
npm run prisma:migrate       # dev: create+apply migrations (needs CREATEDB role for the shadow DB)
npm run prisma:deploy        # prod: apply existing migrations
npm run prisma:studio        # browse data
```
Local DB used so far: Homebrew `postgresql@16`, role `fadiva`/`fadiva` (with `CREATEDB`), database `fadiva`.
