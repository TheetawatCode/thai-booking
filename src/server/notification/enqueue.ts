/**
 * เขียนแผนงานแจ้งเตือนลง NotificationJob ภายใน transaction ของการเปลี่ยนนัด (CLAUDE.md กฎข้อ 4)
 * ห้ามเรียกนอก transaction และห้ามส่งข้อความจากที่นี่ การส่งเป็นหน้าที่ของ dispatcher เท่านั้น
 */
import { REMINDER_TEMPLATES, type NotificationPlan } from "@/domain/notification";
import { Prisma } from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient;

export async function applyNotificationPlan(
  tx: Tx,
  args: {
    tenantId: string;
    bookingId: string;
    plan: NotificationPlan;
    /** บันทึกใน lastError ของงานที่ถูกยกเลิก เช่น BOOKING_RESCHEDULED */
    cancelReason: string;
  },
): Promise<void> {
  const { tenantId, bookingId, plan, cancelReason } = args;

  if (plan.cancel !== "NONE") {
    const onlyReminders =
      plan.cancel === "REMINDERS"
        ? Prisma.sql`AND template IN (${Prisma.join([...REMINDER_TEMPLATES])})`
        : Prisma.empty;
    await tx.$executeRaw`
      UPDATE "NotificationJob" SET status = 'CANCELLED', "lastError" = ${cancelReason}
      WHERE "bookingId" = ${bookingId}::uuid AND "tenantId" = ${tenantId}::uuid
        AND status = 'PENDING' ${onlyReminders}`;
  }

  for (const job of plan.jobs) {
    // key เดิมที่เคยถูกยกเลิก (เช่น เลื่อนไปแล้วเลื่อนกลับเวลาเดิม) กลับมา PENDING
    // ส่วนที่ส่งไปแล้วหรือกำลังส่งไม่แตะ ข้อความหนึ่ง key จึงถูกส่งได้ครั้งเดียว
    await tx.$executeRaw`
      INSERT INTO "NotificationJob" ("tenantId", "bookingId", channel, template, "sendAt", "idempotencyKey")
      VALUES (${tenantId}::uuid, ${bookingId}::uuid, ${job.channel}::"NotificationChannel",
        ${job.template}, ${job.sendAt}, ${job.idempotencyKey})
      ON CONFLICT ("idempotencyKey") DO UPDATE SET
        status = 'PENDING', "sendAt" = EXCLUDED."sendAt", attempts = 0, "lastError" = NULL
      WHERE "NotificationJob".status = 'CANCELLED'`;
  }
}
