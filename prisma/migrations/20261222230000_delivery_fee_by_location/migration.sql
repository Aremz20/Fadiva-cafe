-- Delivery is priced per address by an attendant, not at one flat rate (owner, 22 December 2026).
ALTER TABLE "Settings" ADD COLUMN "deliveryFeeByLocation" BOOLEAN NOT NULL DEFAULT true;
