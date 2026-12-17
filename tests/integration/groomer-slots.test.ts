import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { bookingPolicySchema } from "@/server/booking";
import { createPrismaClient } from "@/server/db";
import { seedDemo } from "@/server/seed";
import { getAvailableSlots, instantAt } from "@/domain/time";
import { totalPriceSatang } from "@/domain/booking";

import { resetDatabase } from "./helpers/fixtures";

const prisma = createPrismaClient();

beforeEach(async () => {
  await resetDatabase(prisma);
  await seedDemo(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});

const DATE = "2027-01-13"; // พุธ
const NOW = instantAt("2027-01-12", "09:00");

async function load() {
  const tenant = await prisma.tenant.findUniqueOrThrow({ where: { slug: "puifai-pet" } });
  const service = await prisma.service.findFirstOrThrow({
    where: { tenantId: tenant.id },
    include: { options: true },
  });
  const resources = await prisma.resource.findMany({
    where: { tenantId: tenant.id },
    orderBy: { sortOrder: "asc" },
  });
  const workingHours = await prisma.workingHours.findMany({ where: { tenantId: tenant.id } });
  const option = (label: string) => service.options.find((o) => o.label === label)!;
  return { tenant, service, resources, workingHours, option };
}

describe("เวลาว่างของ puifai-pet ตามขนาดน้อง", () => {
  it("ขนาด L ใช้ 120 นาที และกันช่วง buffer 15 นาทีท้ายนัดจริง", async () => {
    const { tenant, service, resources, workingHours, option } = await load();
    const nun = resources[0]!;
    const policy = bookingPolicySchema.parse(tenant.bookingPolicy);
    const large = option("L");
    const slotsOf = (options: (typeof large)[], busy: { start: Date; end: Date }[]) =>
      getAvailableSlots({
        tenant: { timezone: "Asia/Bangkok", bookingPolicy: policy },
        service,
        options,
        resourceId: nun.id,
        resources: [nun],
        date: DATE,
        now: NOW,
        workingHours,
        timeOff: [],
        existingBookings: busy.map((b) => ({
          resourceId: nun.id,
          status: "CONFIRMED" as const,
          blockedRange: b,
        })),
      });

    // นัดอื่นของคุณนุ่นกัน 14:00–15:15 (นัด 60 นาที + buffer 15)
    const busy = [{ start: instantAt(DATE, "14:00"), end: instantAt(DATE, "15:15") }];
    const slots = slotsOf([large], busy);
    const at = (hm: string) =>
      slots.find((s) => s.start.getTime() === instantAt(DATE, hm).getTime());

    expect(service.bufferAfterMin).toBe(15);
    const first = at("11:30");
    expect(first?.choices[0]?.durationMin).toBe(120);
    expect(first?.choices[0]?.end).toEqual(instantAt(DATE, "13:30"));
    // 11:30 → กันถึง 13:45 ไม่ชนนัด 14:00 ส่วน 12:00 → กันถึง 14:15 ชน
    expect(at("12:00")).toBeUndefined();
    // หลังนัดเดิมเริ่มได้ตั้งแต่ 15:30 (ตารางทุก 30 นาที) และต้องจบ 17:30 ก่อนปิด 19:00 พร้อม buffer
    expect(at("15:00")).toBeUndefined();
    expect(at("15:30")?.choices[0]?.end).toEqual(instantAt(DATE, "17:30"));
    // จุดเริ่มสุดท้ายของ L: 17:00 จบ 19:00 พอดีเวลาปิด (buffer เลยเวลาปิดได้)
    expect(slots.at(-1)?.start).toEqual(instantAt(DATE, "17:00"));
    expect(slots.at(-1)?.choices[0]?.end).toEqual(instantAt(DATE, "19:00"));

    // ขนาด S (60 + 15) ในช่วงเดียวกัน เริ่ม 12:30 จบ 13:30 ไม่ชนนัด 14:00
    const small = slotsOf([option("S")], busy);
    const s1230 = small.find((s) => s.start.getTime() === instantAt(DATE, "12:30").getTime());
    expect(s1230?.choices[0]?.durationMin).toBe(60);
    expect(
      small.find((s) => s.start.getTime() === instantAt(DATE, "13:00").getTime()),
    ).toBeUndefined();
  });

  it("ราคารวมของแต่ละขนาดจากตัวเลือกใน DB ได้ 450/650/900 บาท", async () => {
    const { service, option } = await load();
    const baht = (label: string) => totalPriceSatang(service.priceSatang, [option(label)])! / 100;
    expect([baht("S"), baht("M"), baht("L")]).toEqual([450, 650, 900]);
  });
});
