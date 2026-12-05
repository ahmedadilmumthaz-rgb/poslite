-- Platform landing page content (editable from tenant management)
CREATE TABLE "platform_content" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedBy" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "platform_content_pkey" PRIMARY KEY ("key")
);
