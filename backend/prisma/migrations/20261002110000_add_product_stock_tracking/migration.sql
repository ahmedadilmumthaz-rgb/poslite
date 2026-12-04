-- AlterTable
ALTER TABLE "products" ADD COLUMN     "trackStock" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "products" ADD COLUMN     "stock" DECIMAL(10,2);
ALTER TABLE "products" ADD COLUMN     "lowStockThreshold" INTEGER NOT NULL DEFAULT 0;