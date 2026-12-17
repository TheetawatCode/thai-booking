/**
 * M5a: ตอนจองต้องเก็บราคารวม ระยะเวลา และตัวเลือกที่เลือกไว้ใน Booking (snapshot)
 * ใช้ seed จริงของร้านรอบ 1 เพื่อให้ตัวเลขตรงกับที่ลูกค้าเห็นหน้าร้าน
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { instantAt } from "@/domain/time";
import { createBooking, type BookingDeps } from "@/server/booking";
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

interface Snapshot {
  slots: number;
  durationMin: number;
  totalPriceSatang: number | null;
  items: {
    id: string;
    label: string;
    kind: string;
    extraDurationMin: number;
    priceDeltaSatang: number;
  }[];
}

async function snapshotOf(bookingId: string): Promise<Snapshot> {
  const row = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
  return row.options as unknown as Snapshot;
}

describe("snapshot ราคาและระยะเวลาตอนจอง", () => {
  it("กรูมมิ่งขนาด L เก็บ 120 นาที 900 บาท (90,000 สตางค์) พร้อมตัวเลือกที่เลือก", async () => {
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
      customer: customer(),
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const snapshot = await snapshotOf(result.booking.id);
    expect(snapshot.durationMin).toBe(120);
    expect(snapshot.totalPriceSatang).toBe(90_000);
    expect(snapshot.slots).toBe(1);
    expect(snapshot.items).toEqual([
      { id: large.id, label: "L", kind: "VARIANT", extraDurationMin: 60, priceDeltaSatang: 45_000 },
    ]);
    // เวลาจบของนัดตรงกับระยะเวลาที่เก็บ
    expect(result.booking.endsAt.getTime() - result.booking.startsAt.getTime()).toBe(120 * 60_000);
  });

  it("เช่าคอร์ต 2 ชั่วโมงเก็บ 120 นาที 360 บาทและจำนวนช่วง 2", async () => {
    const service = await prisma.service.findFirstOrThrow({
      where: { tenant: { slug: "court-one" } },
    });
    const result = await createBooking(deps, {
      tenantSlug: "court-one",
      serviceId: service.id,
      resourceId: "ANY",
      slots: 2,
      startsAt: instantAt("2027-01-13", "20:00").toISOString(),
      customer: customer(),
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const snapshot = await snapshotOf(result.booking.id);
    expect(snapshot).toMatchObject({
      slots: 2,
      durationMin: 120,
      totalPriceSatang: 36_000,
      items: [],
    });
  });

  it("ตัดผมไม่มีตัวเลือกเก็บราคาฐานและระยะเวลาฐาน", async () => {
    const service = await prisma.service.findFirstOrThrow({
      where: { tenant: { slug: "lawan-atelier" }, name: "ตัดผมสั้น" },
    });
    const result = await createBooking(deps, {
      tenantSlug: "lawan-atelier",
      serviceId: service.id,
      resourceId: "ANY",
      startsAt: instantAt("2027-01-13", "13:00").toISOString(),
      customer: customer(),
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(await snapshotOf(result.booking.id)).toMatchObject({
      durationMin: 60,
      totalPriceSatang: 120_000,
      items: [],
    });
  });

  it("แก้ราคาบริการภายหลังแล้ว snapshot ของนัดเดิมไม่เปลี่ยน", async () => {
    const service = await prisma.service.findFirstOrThrow({
      where: { tenant: { slug: "lawan-atelier" }, name: "ตัดผมสั้น" },
    });
    const result = await createBooking(deps, {
      tenantSlug: "lawan-atelier",
      serviceId: service.id,
      resourceId: "ANY",
      startsAt: instantAt("2027-01-13", "13:00").toISOString(),
      customer: customer(),
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    await prisma.service.update({ where: { id: service.id }, data: { priceSatang: 200_000 } });
    expect((await snapshotOf(result.booking.id)).totalPriceSatang).toBe(120_000);
  });
});
