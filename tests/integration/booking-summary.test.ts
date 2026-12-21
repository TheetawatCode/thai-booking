/** M5a: หน้าสรุปหลังจอง (manage token) อ่านนัดได้เฉพาะของร้านที่ slug ตรง */
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { instantAt } from "@/domain/time";
import { createBooking, getBookingSummary, type BookingDeps } from "@/server/booking";
import { createPrismaClient } from "@/server/db";
import { seedDemo } from "@/server/seed";

import { customer, fakeClock, resetDatabase } from "./helpers/fixtures";

const prisma = createPrismaClient();
let deps: BookingDeps;

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetDatabase(prisma);
  await seedDemo(prisma);
  deps = { prisma, clock: fakeClock() };
});

async function bookPetL() {
  const service = await prisma.service.findFirstOrThrow({
    where: { tenant: { slug: "puifai-pet" } },
    include: { options: true },
  });
  const large = service.options.find((o) => o.label === "L")!;
  const result = await createBooking(deps, {
    tenantSlug: "puifai-pet",
    serviceId: service.id,
    resourceId: "ANY",
    optionIds: [large.id],
    startsAt: instantAt("2027-01-13", "10:00").toISOString(),
    customer: customer("คุณใบเตย"),
  });
  if (!result.ok) throw new Error("ต้องจองสำเร็จ");
  return result;
}

describe("getBookingSummary", () => {
  it("อ่านนัดด้วย token ได้ครบ: บริการ ผู้ให้บริการ เวลา ราคา และตัวเลือกจาก snapshot", async () => {
    const booked = await bookPetL();
    const result = await getBookingSummary(deps, {
      tenantSlug: "puifai-pet",
      token: booked.manageToken,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.summary).toMatchObject({
      tenantName: "ปุยฝ้าย เพ็ทกรูมมิ่ง",
      tenantPhone: "02-555-0103",
      serviceName: "อาบน้ำ + ตัดขน",
      contactName: "คุณใบเตย",
      status: "CONFIRMED",
      durationMin: 120,
      totalPriceSatang: 90_000,
      optionLabels: ["L"],
    });
    expect(result.summary.resourceName).toMatch(/^คุณ/);
    expect(result.summary.startsAt.toISOString()).toBe(
      instantAt("2027-01-13", "10:00").toISOString(),
    );
  });

  it("ไม่คืนเบอร์โทรหรืออีเมลของลูกค้าในสรุป", async () => {
    const booked = await bookPetL();
    const result = await getBookingSummary(deps, {
      tenantSlug: "puifai-pet",
      token: booked.manageToken,
    });
    if (!result.ok) throw new Error("ต้องสำเร็จ");
    expect(Object.keys(result.summary)).not.toContain("contactPhone");
    expect(Object.keys(result.summary)).not.toContain("contactEmail");
  });

  it("token ผิดรูปแบบ token ที่ไม่มี หรือ slug ของร้านอื่น ได้ NOT_FOUND", async () => {
    const booked = await bookPetL();
    expect(await getBookingSummary(deps, { tenantSlug: "puifai-pet", token: "abc" })).toEqual({
      ok: false,
      code: "NOT_FOUND",
    });
    expect(
      await getBookingSummary(deps, { tenantSlug: "puifai-pet", token: "A".repeat(43) }),
    ).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(
      await getBookingSummary(deps, { tenantSlug: "court-one", token: booked.manageToken }),
    ).toEqual({ ok: false, code: "NOT_FOUND" });
  });

  it("เลยนัดจบไปเกิน 7 วันได้ TOKEN_EXPIRED", async () => {
    const booked = await bookPetL();
    const clock = fakeClock();
    clock.set(instantAt("2027-01-21", "12:00"));
    expect(
      await getBookingSummary(
        { prisma, clock },
        { tenantSlug: "puifai-pet", token: booked.manageToken },
      ),
    ).toEqual({ ok: false, code: "TOKEN_EXPIRED" });
  });
});
