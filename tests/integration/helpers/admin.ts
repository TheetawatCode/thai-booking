import type { PrismaClient } from "@/generated/prisma/client";
import { hashPassword } from "@/server/auth/password";

export const TEST_PASSWORD = "รหัสผ่านทดสอบ-1234";

/** สร้างผู้ใช้หลังบ้านและ Membership (ฐานข้อมูลเทสต์เท่านั้น) */
export async function createStaffUser(
  prisma: PrismaClient,
  email: string,
  memberships: { tenantId: string; role: "OWNER" | "STAFF" }[],
  password = TEST_PASSWORD,
) {
  return prisma.staffUser.create({
    data: {
      email,
      name: `ผู้ใช้ ${email}`,
      passwordHash: await hashPassword(password),
      memberships: { create: memberships },
    },
  });
}
