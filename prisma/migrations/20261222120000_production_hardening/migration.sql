-- Production hardening. Additive only: no column or row is dropped.
-- Safe on a database that already holds orders (see the backfills below).

-- CreateEnum
CREATE TYPE "OrderChannel" AS ENUM ('ONLINE', 'WHATSAPP');

-- CreateEnum
CREATE TYPE "NotificationStatus" AS ENUM ('SENT', 'FAILED', 'SKIPPED');

-- AlterEnum
ALTER TYPE "OrderStatus" ADD VALUE 'PENDING_CONFIRMATION';
ALTER TYPE "OrderStatus" ADD VALUE 'EXPIRED';

-- AlterEnum
ALTER TYPE "PaymentProviderKind" ADD VALUE 'MANUAL';

-- AlterEnum
ALTER TYPE "PaymentStatus" ADD VALUE 'AMOUNT_MISMATCH';

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "accessToken" TEXT,
ADD COLUMN     "attentionReason" TEXT,
ADD COLUMN     "channel" "OrderChannel" NOT NULL DEFAULT 'ONLINE',
ADD COLUMN     "confirmedAt" TIMESTAMP(3),
ADD COLUMN     "expiresAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN     "stockDeducted" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "stockReserved" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "PaymentTransaction" ADD COLUMN     "creditedAt" TIMESTAMP(3),
ADD COLUMN     "note" TEXT,
ADD COLUMN     "recordedById" TEXT,
ADD COLUMN     "refundReference" TEXT,
ADD COLUMN     "refundedAmountKobo" INTEGER,
ADD COLUMN     "refundedAt" TIMESTAMP(3),
ADD COLUMN     "verifiedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "PaymentWebhookEvent" ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lastError" TEXT;

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "stockReserved" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Settings" ADD COLUMN     "deliveryEstimateText" TEXT NOT NULL DEFAULT 'Typically 45–90 minutes after payment is confirmed, during opening hours.',
ADD COLUMN     "legalName" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "manualPaymentsEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "openingHoursText" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "orderAlertEmails" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "whatsappCheckoutEnabled" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "sessionVersion" INTEGER NOT NULL DEFAULT 0;

-- ── Backfills ────────────────────────────────────────────────────────────────
-- Existing orders get an unguessable token (244 random bits) before NOT NULL.
UPDATE "Order"
SET "accessToken" = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
WHERE "accessToken" IS NULL;
ALTER TABLE "Order" ALTER COLUMN "accessToken" SET NOT NULL;

-- Existing unpaid orders become eligible for expiry a day after they were placed.
UPDATE "Order"
SET "expiresAt" = "placedAt" + INTERVAL '24 hours'
WHERE "status" = 'PENDING_PAYMENT' AND "expiresAt" IS NULL;

-- Lines whose stock was already drawn down keep that fact, so a later
-- cancellation puts back exactly what was taken.
UPDATE "OrderItem" oi
SET "stockDeducted" = oi."quantity"
FROM "Order" o
WHERE o."id" = oi."orderId"
  AND o."status" <> 'CANCELLED'
  AND EXISTS (
    SELECT 1 FROM "InventoryLog" l
    WHERE l."orderId" = oi."orderId" AND l."productId" = oi."productId" AND l."reason" = 'SALE'
  );

-- Payments that settled an order before this column existed.
UPDATE "PaymentTransaction" t
SET "creditedAt" = o."paidAt"
FROM "Order" o
WHERE o."id" = t."orderId" AND o."paidAt" IS NOT NULL
  AND t."status" IN ('PAID', 'REFUND_REQUESTED', 'REFUNDED', 'VOIDED');

-- Invite links are now stored as SHA-256 hashes. Links already sent keep working.
UPDATE "StaffInvite" SET "token" = encode(sha256(convert_to("token", 'UTF8')), 'hex');

-- The old code could push stock below zero. Record the correction, then clamp.
INSERT INTO "InventoryLog" ("id", "productId", "change", "reason", "resultingStock", "note")
SELECT 'mig_' || replace(gen_random_uuid()::text, '-', ''), "id", -"stockOnHand", 'RECOUNT', 0,
       'Negative stock corrected to 0 during the production-hardening migration'
FROM "Product" WHERE "stockOnHand" < 0;
UPDATE "Product" SET "stockOnHand" = 0 WHERE "stockOnHand" < 0;

-- ── Constraints Prisma cannot express ────────────────────────────────────────
ALTER TABLE "Product" ADD CONSTRAINT "Product_stockOnHand_nonnegative" CHECK ("stockOnHand" >= 0);
ALTER TABLE "Product" ADD CONSTRAINT "Product_stockReserved_nonnegative" CHECK ("stockReserved" >= 0);
ALTER TABLE "Product" ADD CONSTRAINT "Product_priceKobo_nonnegative" CHECK ("priceKobo" >= 0);
ALTER TABLE "Order" ADD CONSTRAINT "Order_totalKobo_nonnegative" CHECK ("totalKobo" >= 0);

-- At most one open attempt per order and provider, so a double click or a
-- second tab cannot start two charges.
CREATE UNIQUE INDEX "PaymentTransaction_one_open_attempt"
  ON "PaymentTransaction" ("orderId", "provider")
  WHERE "status" IN ('INITIATED', 'PENDING');

-- CreateTable
CREATE TABLE "NotificationLog" (
    "id" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "status" "NotificationStatus" NOT NULL,
    "error" TEXT,
    "orderId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NotificationLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateLimitBucket" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "resetAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateLimitBucket_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "NotificationLog_orderId_idx" ON "NotificationLog"("orderId");

-- CreateIndex
CREATE INDEX "NotificationLog_status_createdAt_idx" ON "NotificationLog"("status", "createdAt");

-- CreateIndex
CREATE INDEX "RateLimitBucket_resetAt_idx" ON "RateLimitBucket"("resetAt");

-- CreateIndex
CREATE UNIQUE INDEX "Order_accessToken_key" ON "Order"("accessToken");

-- CreateIndex
CREATE INDEX "Order_status_expiresAt_idx" ON "Order"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "Order_guestEmail_idx" ON "Order"("guestEmail");

-- AddForeignKey
ALTER TABLE "NotificationLog" ADD CONSTRAINT "NotificationLog_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

