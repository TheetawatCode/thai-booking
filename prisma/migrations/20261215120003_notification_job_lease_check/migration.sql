-- CreateIndex
CREATE INDEX "NotificationJob_status_lockedUntil_idx" ON "NotificationJob"("status", "lockedUntil");

-- lease มีเฉพาะงานที่กำลังส่ง (raw SQL: Prisma ไม่รองรับ check constraint)
ALTER TABLE "NotificationJob" ADD CONSTRAINT notification_job_lease_only_when_sending
  CHECK ((status = 'SENDING') = ("lockedUntil" IS NOT NULL));
