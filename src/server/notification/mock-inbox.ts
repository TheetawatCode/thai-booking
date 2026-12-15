import type { NotificationChannel } from "@/domain/notification";
import type { PrismaClient } from "@/generated/prisma/client";

/**
 * รายการข้อความที่ระบบ "ส่ง" ในโหมด mock ของร้านหนึ่ง ใหม่สุดก่อน (ใช้ในกล่องข้อความจำลอง M6)
 * tenantId ต้องมาจาก Membership ของผู้ใช้ ห้ามรับจาก client
 */
export async function listMockMessages(
  prisma: Pick<PrismaClient, "mockMessage">,
  tenantId: string,
  opts: { channel?: NotificationChannel; limit?: number } = {},
) {
  return prisma.mockMessage.findMany({
    where: { tenantId, ...(opts.channel ? { channel: opts.channel } : {}) },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: Math.min(Math.max(opts.limit ?? 50, 1), 200),
    select: {
      id: true,
      bookingId: true,
      channel: true,
      template: true,
      to: true,
      subject: true,
      html: true,
      text: true,
      createdAt: true,
    },
  });
}
