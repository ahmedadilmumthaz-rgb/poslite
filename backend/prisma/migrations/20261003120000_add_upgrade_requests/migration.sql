-- CreateEnum
CREATE TYPE "UpgradeRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "upgrade_requests" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "requestedPlan" "PlanType" NOT NULL DEFAULT 'PRO',
    "outletCount" INTEGER NOT NULL DEFAULT 1,
    "billingPeriod" TEXT NOT NULL DEFAULT 'MONTHLY',
    "priceMonthly" DOUBLE PRECISION NOT NULL,
    "paymentReference" TEXT,
    "receiptUrl" TEXT,
    "receiptKey" TEXT,
    "notes" TEXT,
    "status" "UpgradeRequestStatus" NOT NULL DEFAULT 'PENDING',
    "resolutionNote" TEXT,
    "resolvedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "upgrade_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "upgrade_requests_status_createdAt_idx" ON "upgrade_requests"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "upgrade_requests" ADD CONSTRAINT "upgrade_requests_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;