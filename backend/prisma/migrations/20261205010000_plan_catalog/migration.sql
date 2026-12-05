-- Plan catalog simplification: STANDARD / PRO / ENTERPRISE.
-- Rebuild the enum so the legacy FREE/LITE values disappear and existing
-- rows are mapped to STANDARD.

ALTER TYPE "PlanType" RENAME TO "PlanType_old";

CREATE TYPE "PlanType" AS ENUM ('STANDARD', 'PRO', 'ENTERPRISE');

-- tenants.plan
ALTER TABLE "tenants" ALTER COLUMN "plan" DROP DEFAULT;
ALTER TABLE "tenants"
    ALTER COLUMN "plan" TYPE "PlanType"
    USING (
        CASE "plan"::text
            WHEN 'FREE' THEN 'STANDARD'
            WHEN 'LITE' THEN 'STANDARD'
            ELSE "plan"::text
        END
    )::"PlanType";
ALTER TABLE "tenants" ALTER COLUMN "plan" SET DEFAULT 'STANDARD';

-- subscriptions.plan
ALTER TABLE "subscriptions" ALTER COLUMN "plan" DROP DEFAULT;
ALTER TABLE "subscriptions"
    ALTER COLUMN "plan" TYPE "PlanType"
    USING (
        CASE "plan"::text
            WHEN 'FREE' THEN 'STANDARD'
            WHEN 'LITE' THEN 'STANDARD'
            ELSE "plan"::text
        END
    )::"PlanType";
ALTER TABLE "subscriptions" ALTER COLUMN "plan" SET DEFAULT 'STANDARD';

-- upgrade_requests.requestedPlan
ALTER TABLE "upgrade_requests" ALTER COLUMN "requestedPlan" DROP DEFAULT;
ALTER TABLE "upgrade_requests"
    ALTER COLUMN "requestedPlan" TYPE "PlanType"
    USING (
        CASE "requestedPlan"::text
            WHEN 'FREE' THEN 'STANDARD'
            WHEN 'LITE' THEN 'STANDARD'
            ELSE "requestedPlan"::text
        END
    )::"PlanType";
ALTER TABLE "upgrade_requests" ALTER COLUMN "requestedPlan" SET DEFAULT 'PRO';

DROP TYPE "PlanType_old";
