import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { authenticateStaff, listMemberships, resolveStaffContext } from "@/server/admin";
import { createPrismaClient } from "@/server/db";

import { TEST_PASSWORD, createStaffUser } from "./helpers/admin";
import { createSalon, resetDatabase } from "./helpers/fixtures";

const prisma = createPrismaClient();

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetDatabase(prisma);
});

describe("เข้าสู่ระบบหลังบ้าน", () => {
  it("อีเมลและรหัสผ่านถูกต้องได้ผู้ใช้ (อีเมลไม่สนตัวพิมพ์เล็ก/ใหญ่และช่องว่างหัวท้าย)", async () => {
    const a = await createSalon(prisma, "shop-a");
    const user = await createStaffUser(prisma, "owner@example.com", [
      { tenantId: a.tenantId, role: "OWNER" },
    ]);
    const found = await authenticateStaff(prisma, "  Owner@Example.com ", TEST_PASSWORD);
    expect(found?.id).toBe(user.id);
  });

  it("รหัสผ่านผิด อีเมลที่ไม่มี หรือค่าว่าง ได้ null เหมือนกันหมด", async () => {
    const a = await createSalon(prisma, "shop-a");
    await createStaffUser(prisma, "owner@example.com", [{ tenantId: a.tenantId, role: "OWNER" }]);
    expect(await authenticateStaff(prisma, "owner@example.com", "ผิด")).toBeNull();
    expect(await authenticateStaff(prisma, "nobody@example.com", TEST_PASSWORD)).toBeNull();
    expect(await authenticateStaff(prisma, "", "")).toBeNull();
  });

  it("ผู้ใช้ที่ไม่มี Membership เข้าสู่ระบบไม่ได้", async () => {
    await createStaffUser(prisma, "lonely@example.com", []);
    expect(await authenticateStaff(prisma, "lonely@example.com", TEST_PASSWORD)).toBeNull();
  });
});

describe("Membership และร้านที่กำลังใช้งาน", () => {
  it("รายการร้านของผู้ใช้มีเฉพาะร้านที่เป็นสมาชิก พร้อมบทบาทของแต่ละร้าน", async () => {
    const a = await createSalon(prisma, "shop-a");
    const b = await createSalon(prisma, "shop-b");
    await createSalon(prisma, "shop-c");
    const user = await createStaffUser(prisma, "multi@example.com", [
      { tenantId: a.tenantId, role: "OWNER" },
      { tenantId: b.tenantId, role: "STAFF" },
    ]);
    const list = await listMemberships(prisma, user.id);
    expect(list.map((m) => [m.slug, m.role]).toSorted()).toEqual([
      ["shop-a", "OWNER"],
      ["shop-b", "STAFF"],
    ]);
  });

  it("ขอสลับไปร้านที่เป็นสมาชิกได้ และบทบาทเป็นของร้านนั้น", async () => {
    const a = await createSalon(prisma, "shop-a");
    const b = await createSalon(prisma, "shop-b");
    const user = await createStaffUser(prisma, "multi@example.com", [
      { tenantId: a.tenantId, role: "OWNER" },
      { tenantId: b.tenantId, role: "STAFF" },
    ]);
    const ctx = await resolveStaffContext(prisma, user.id, b.tenantId);
    expect(ctx).toEqual({ staffUserId: user.id, tenantId: b.tenantId, role: "STAFF" });
  });

  it("ขอร้านที่ไม่ได้เป็นสมาชิก (หรือส่งค่าขยะ) จะไม่ได้ร้านนั้น แต่ตกกลับไปใช้ร้านของตัวเอง", async () => {
    const a = await createSalon(prisma, "shop-a");
    const b = await createSalon(prisma, "shop-b");
    const user = await createStaffUser(prisma, "a-only@example.com", [
      { tenantId: a.tenantId, role: "STAFF" },
    ]);
    for (const requested of [b.tenantId, "not-a-uuid", "", null, undefined]) {
      const ctx = await resolveStaffContext(prisma, user.id, requested);
      expect(ctx?.tenantId, String(requested)).toBe(a.tenantId);
    }
  });

  it("ผู้ใช้ที่ถูกถอด Membership ทั้งหมดไม่ได้ context (เซสชันเก่าใช้ต่อไม่ได้)", async () => {
    const a = await createSalon(prisma, "shop-a");
    const user = await createStaffUser(prisma, "gone@example.com", [
      { tenantId: a.tenantId, role: "OWNER" },
    ]);
    await prisma.membership.deleteMany({ where: { staffUserId: user.id } });
    expect(await resolveStaffContext(prisma, user.id, a.tenantId)).toBeNull();
  });

  it("บทบาทอ่านจากฐานข้อมูลทุกครั้ง: ถูกลดจาก OWNER เป็น STAFF แล้วมีผลทันที", async () => {
    const a = await createSalon(prisma, "shop-a");
    const user = await createStaffUser(prisma, "demoted@example.com", [
      { tenantId: a.tenantId, role: "OWNER" },
    ]);
    expect((await resolveStaffContext(prisma, user.id, a.tenantId))?.role).toBe("OWNER");
    await prisma.membership.updateMany({
      where: { staffUserId: user.id },
      data: { role: "STAFF" },
    });
    expect((await resolveStaffContext(prisma, user.id, a.tenantId))?.role).toBe("STAFF");
  });
});
