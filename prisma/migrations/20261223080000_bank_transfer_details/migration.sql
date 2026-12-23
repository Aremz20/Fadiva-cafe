-- The business account customers can transfer to, entered by an admin in Settings.
ALTER TABLE "Settings"
  ADD COLUMN "bankName" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "bankAccountName" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "bankAccountNumber" TEXT NOT NULL DEFAULT '';
