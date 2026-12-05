-- Swipe billing: settings, orders, webhook dedupe and paid-period tracking

ALTER TABLE "subscriptions" ADD COLUMN "periodEndsAt" TIMESTAMP(3);

CREATE TABLE "swipe_settings" (
    "id" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "environment" TEXT NOT NULL DEFAULT 'development',
    "baseUrl" TEXT,
    "clientId" TEXT,
    "clientSecret" TEXT,
    "webhookSecret" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'MVR',
    "paymentType" TEXT NOT NULL DEFAULT 'QR',
    "updatedBy" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "swipe_settings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "billing_orders" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "plan" "PlanType" NOT NULL,
    "period" TEXT NOT NULL DEFAULT 'MONTH',
    "amount" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "swipePaymentId" TEXT,
    "swipeReference" TEXT,
    "swipeShortCode" TEXT,
    "qrPngBase64" TEXT,
    "paymentUrl" TEXT,
    "description" TEXT,
    "expiresAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "raw" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "billing_orders_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "swipe_webhook_events" (
    "webhookId" TEXT NOT NULL,
    "eventType" TEXT,
    "payload" JSONB,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "swipe_webhook_events_pkey" PRIMARY KEY ("webhookId")
);

CREATE UNIQUE INDEX "billing_orders_swipePaymentId_key" ON "billing_orders"("swipePaymentId");
CREATE UNIQUE INDEX "billing_orders_swipeReference_key" ON "billing_orders"("swipeReference");
CREATE INDEX "billing_orders_tenantId_status_idx" ON "billing_orders"("tenantId", "status");
CREATE INDEX "billing_orders_tenantId_plan_period_status_idx" ON "billing_orders"("tenantId", "plan", "period", "status");
CREATE INDEX "billing_orders_createdAt_idx" ON "billing_orders"("createdAt");

ALTER TABLE "billing_orders" ADD CONSTRAINT "billing_orders_tenantId_fkey"
    FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
