-- AlterTable
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "variants" JSONB;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "tableId" TEXT;
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "tableName" TEXT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "orders_tableId_idx" ON "orders"("tableId");

-- AlterTable
ALTER TABLE "order_items" ADD COLUMN IF NOT EXISTS "variantId" TEXT;
ALTER TABLE "order_items" ADD COLUMN IF NOT EXISTS "variantName" TEXT;
