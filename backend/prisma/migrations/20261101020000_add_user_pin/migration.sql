-- AlterTable
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "pin" TEXT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "users_tenantId_pin_idx" ON "users"("tenantId", "pin");
