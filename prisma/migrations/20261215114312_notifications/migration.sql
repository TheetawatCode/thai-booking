-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "contactLineUserId" TEXT;

-- CreateTable
CREATE TABLE "MockMessage" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenantId" UUID NOT NULL,
    "bookingId" UUID NOT NULL,
    "jobId" UUID NOT NULL,
    "channel" "NotificationChannel" NOT NULL,
    "template" TEXT NOT NULL,
    "to" TEXT NOT NULL,
    "subject" TEXT,
    "html" TEXT,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "MockMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MockMessage_tenantId_createdAt_idx" ON "MockMessage"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "MockMessage_jobId_idx" ON "MockMessage"("jobId");

-- CreateIndex
CREATE INDEX "NotificationJob_bookingId_idx" ON "NotificationJob"("bookingId");

-- AddForeignKey
ALTER TABLE "MockMessage" ADD CONSTRAINT "MockMessage_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MockMessage" ADD CONSTRAINT "MockMessage_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MockMessage" ADD CONSTRAINT "MockMessage_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "NotificationJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;
