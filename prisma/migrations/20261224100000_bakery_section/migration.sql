-- Fadiva's Delight has its own bakery (board review, 24 December 2026).
ALTER TYPE "Section" ADD VALUE IF NOT EXISTS 'BAKERY' BEFORE 'RESTAURANT';
ALTER TABLE "Settings" ADD COLUMN "instagram" TEXT NOT NULL DEFAULT '';
