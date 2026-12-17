import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { createPrismaClient } from "@/server/db";
import { getTenantBySlug, listResources, listServices, listTenants } from "@/server/tenant";

import { createSalon, resetDatabase } from "./helpers/fixtures";

const prisma = createPrismaClient();

beforeEach(async () => {
  await resetDatabase(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("ข้อมูลของร้านแยกกัน (CLAUDE.md กฎข้อ 3)", () => {
  it("หาร้านด้วย slug ได้ร้านที่ถูกต้อง และ slug ที่ไม่มีได้ null", async () => {
    const a = await createSalon(prisma, "shop-a");
    await createSalon(prisma, "shop-b");

    const found = await getTenantBySlug(prisma, "shop-a");
    expect(found?.id).toBe(a.tenantId);
    expect(found?.slug).toBe("shop-a");
    expect(await getTenantBySlug(prisma, "no-such-shop")).toBeNull();
  });

  it("query บริการของร้าน A ไม่เห็นบริการของร้าน B แม้ชื่อบริการเหมือนกัน", async () => {
    const a = await createSalon(prisma, "shop-a");
    const b = await createSalon(prisma, "shop-b");

    const servicesA = await listServices(prisma, a.tenantId);
    const servicesB = await listServices(prisma, b.tenantId);

    expect(servicesA.map((s) => s.id)).toEqual([a.serviceId]);
    expect(servicesB.map((s) => s.id)).toEqual([b.serviceId]);
    expect(servicesA.map((s) => s.name)).toEqual(servicesB.map((s) => s.name));
  });

  it("query resource ของร้าน A ไม่เห็น resource ของร้าน B", async () => {
    const a = await createSalon(prisma, "shop-a");
    const b = await createSalon(prisma, "shop-b");

    const idsA = (await listResources(prisma, a.tenantId)).map((r) => r.id);
    const idsB = (await listResources(prisma, b.tenantId)).map((r) => r.id);

    expect(idsA.toSorted()).toEqual([...a.resourceIds].toSorted());
    expect(idsB.toSorted()).toEqual([...b.resourceIds].toSorted());
    expect(idsA.some((id) => idsB.includes(id))).toBe(false);
  });

  it("บริการและ resource ที่ปิดใช้งานแล้วไม่แสดง และ resource เรียงตาม sortOrder", async () => {
    const a = await createSalon(prisma, "shop-a");
    await prisma.service.update({ where: { id: a.serviceId }, data: { isActive: false } });
    await prisma.resource.update({ where: { id: a.resourceIds[0] }, data: { isActive: false } });

    expect(await listServices(prisma, a.tenantId)).toEqual([]);
    const resources = await listResources(prisma, a.tenantId);
    expect(resources.map((r) => r.id)).toEqual([a.resourceIds[1]]);

    await prisma.resource.update({
      where: { id: a.resourceIds[0] },
      data: { isActive: true, sortOrder: 5 },
    });
    expect((await listResources(prisma, a.tenantId)).map((r) => r.id)).toEqual([
      a.resourceIds[1],
      a.resourceIds[0],
    ]);
  });

  it("รายการร้านทั้งหมดเรียงตาม slug และไม่ส่งข้อมูลภายในอย่าง bookingPolicy ออกไป", async () => {
    await createSalon(prisma, "shop-b");
    await createSalon(prisma, "shop-a");

    const tenants = await listTenants(prisma);
    expect(tenants.map((t) => t.slug)).toEqual(["shop-a", "shop-b"]);
    // ส่งเฉพาะค่าที่หน้าร้านใช้ (allowAnyResource สรุปมาจาก policy) ไม่ส่ง bookingPolicy ดิบ
    expect(Object.keys(tenants[0]!).toSorted()).toEqual(
      ["allowAnyResource", "id", "name", "resourceLabel", "slug", "themeKey"].toSorted(),
    );
    expect(tenants[0]).not.toHaveProperty("bookingPolicy");
  });

  it("ราคาแปลงจากสตางค์เป็นบาทเต็มสำหรับหน้าร้าน", async () => {
    const a = await createSalon(prisma, "shop-a");
    const [service] = await listServices(prisma, a.tenantId);
    expect(service?.priceBaht).toBe(300);
    expect(service?.options).toEqual([
      expect.objectContaining({
        label: "ผมยาว",
        kind: "VARIANT",
        extraDurationMin: 30,
        priceDeltaSatang: 0,
      }),
    ]);
    expect(service?.durationMin).toBe(60);
  });
});
