/**
 * M5a: ข้อมูลเวลาว่างสำหรับหน้าจอง/หน้าร้าน (14 วันในคำขอเดียว) ต้องตรงกับ Time Engine
 * และกรองตามร้านจาก slug เท่านั้น (CLAUDE.md กฎข้อ 3)
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { bangkokDateKey, instantAt } from "@/domain/time";
import {
  createBooking,
  getAvailability,
  getEarliestByResource,
  type BookingDeps,
} from "@/server/booking";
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
  deps = { prisma, clock: fakeClock() }; // อา. 10 ม.ค. 2570 10:00
});

async function serviceOf(slug: string, name?: string) {
  return prisma.service.findFirstOrThrow({
    where: { tenant: { slug }, ...(name ? { name } : {}) },
    include: { options: true },
  });
}

describe("getAvailability", () => {
  it("คืน 14 วันเรียงต่อเนื่องเริ่มจากวันนี้ตามเวลาไทย", async () => {
    const service = await serviceOf("puifai-pet");
    const result = await getAvailability(deps, { tenantSlug: "puifai-pet", serviceId: service.id });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.today).toBe("2027-01-10");
    expect(result.days).toHaveLength(14);
    expect(result.days[0]!.date).toBe("2027-01-10");
    expect(result.days[13]!.date).toBe("2027-01-23");
  });

  it("วันนี้ไม่มีจุดที่เลยมาแล้วหรือใกล้กว่า minLeadMin (10:00 + 120 นาที = 12:00)", async () => {
    const service = await serviceOf("puifai-pet");
    const result = await getAvailability(deps, { tenantSlug: "puifai-pet", serviceId: service.id });
    if (!result.ok) throw new Error("ต้องสำเร็จ");
    const first = result.days[0]!.slots[0]!;
    expect(first.start.toISOString()).toBe(instantAt("2027-01-10", "12:00").toISOString());
  });

  it("ตัวเลือกไซส์ L ทำให้จุดเริ่มสุดท้ายของวันเร็วขึ้น (120 นาทีต้องจบก่อนปิด 19:00)", async () => {
    const service = await serviceOf("puifai-pet");
    const large = service.options.find((o) => o.label === "L")!;
    const result = await getAvailability(deps, {
      tenantSlug: "puifai-pet",
      serviceId: service.id,
      optionIds: [large.id],
    });
    if (!result.ok) throw new Error("ต้องสำเร็จ");
    const day = result.days[2]!;
    const last = day.slots.at(-1)!;
    expect(last.start.toISOString()).toBe(instantAt(day.date, "17:00").toISOString());
    expect(last.choices[0]!.end.toISOString()).toBe(instantAt(day.date, "19:00").toISOString());
  });

  it("ร้านปิดวันจันทร์ วันนั้นไม่มีเวลาว่างเลย", async () => {
    const service = await serviceOf("lawan-atelier", "ตัดผมสั้น");
    const result = await getAvailability(deps, {
      tenantSlug: "lawan-atelier",
      serviceId: service.id,
    });
    if (!result.ok) throw new Error("ต้องสำเร็จ");
    const monday = result.days.find((d) => d.date === "2027-01-11")!;
    expect(monday.slots).toEqual([]);
    expect(monday.open).toEqual([]);
  });

  it("คอร์ตข้ามเที่ยงคืน: เริ่ม 00:00 ถือเป็นของวันที่เปิด และ MULTI_SLOT ได้ตัวเลือก 1–3 ชั่วโมง", async () => {
    const service = await serviceOf("court-one");
    const result = await getAvailability(deps, { tenantSlug: "court-one", serviceId: service.id });
    if (!result.ok) throw new Error("ต้องสำเร็จ");
    const day = result.days[3]!; // พุธ 13 ม.ค.
    const starts = day.slots.map((s) => s.start.toISOString());
    expect(starts[0]).toBe(instantAt(day.date, "16:00").toISOString());
    expect(starts.at(-1)).toBe(
      instantAt(bangkokDateKey(new Date(starts.at(-1)!)), "00:00").toISOString(),
    );
    expect(day.slots[0]!.choices.map((c) => c.slots)).toEqual([1, 2, 3]);
    // ช่วง 23:00 จองได้สูงสุด 2 ชั่วโมง (ปิด 01:00)
    const at23 = day.slots.find(
      (s) => s.start.toISOString() === instantAt(day.date, "23:00").toISOString(),
    )!;
    expect(at23.choices.map((c) => c.slots)).toEqual([1, 2]);
  });

  it("ช่องที่ถูกจองหายจาก slots แต่ยังอยู่ใน open (ตารางคอร์ตแสดงว่า เต็ม)", async () => {
    const service = await serviceOf("court-one");
    const courts = await prisma.resource.findMany({
      where: { tenant: { slug: "court-one" } },
      orderBy: { sortOrder: "asc" },
    });
    const booked = await createBooking(deps, {
      tenantSlug: "court-one",
      serviceId: service.id,
      resourceId: courts[1]!.id,
      startsAt: instantAt("2027-01-13", "20:00").toISOString(),
      customer: customer(),
    });
    expect(booked.ok).toBe(true);

    const result = await getAvailability(deps, { tenantSlug: "court-one", serviceId: service.id });
    if (!result.ok) throw new Error("ต้องสำเร็จ");
    const day = result.days.find((d) => d.date === "2027-01-13")!;
    const t = instantAt("2027-01-13", "20:00").toISOString();
    const free = day.slots.find((s) => s.start.toISOString() === t)!;
    const open = day.open.find((o) => o.start.toISOString() === t)!;
    expect(free.choices[0]!.resourceIds).not.toContain(courts[1]!.id);
    expect(free.choices[0]!.resourceIds).toHaveLength(3);
    expect(open.resourceIds).toContain(courts[1]!.id);
    expect(open.resourceIds).toHaveLength(4);
  });

  it("บริการของร้านอื่นหรือที่ไม่มีอยู่ได้ NOT_FOUND แม้ slug ถูก", async () => {
    const pet = await serviceOf("puifai-pet");
    const wrongShop = await getAvailability(deps, { tenantSlug: "court-one", serviceId: pet.id });
    expect(wrongShop).toEqual({ ok: false, code: "NOT_FOUND" });
    const noShop = await getAvailability(deps, { tenantSlug: "no-such", serviceId: pet.id });
    expect(noShop).toEqual({ ok: false, code: "NOT_FOUND" });
  });

  it("ตัวเลือกที่ไม่ใช่ของบริการนี้ได้ INVALID_INPUT", async () => {
    const pet = await serviceOf("puifai-pet");
    const other = await serviceOf("lawan-atelier", "ตัดผมสั้น");
    const result = await getAvailability(deps, {
      tenantSlug: "puifai-pet",
      serviceId: pet.id,
      optionIds: [other.id],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("INVALID_INPUT");
  });
});

describe("getEarliestByResource: เวลาว่างเร็วสุดของสไตลิสต์แต่ละคน", () => {
  it("แต่ละคนได้เวลาแรกที่ว่างจริง และเลื่อนไปเมื่อเวลาแรกถูกจอง", async () => {
    const before = await getEarliestByResource(deps, { tenantSlug: "lawan-atelier" });
    if (!before.ok) throw new Error("ต้องสำเร็จ");
    const people = await prisma.resource.findMany({
      where: { tenant: { slug: "lawan-atelier" } },
      orderBy: { sortOrder: "asc" },
    });
    const ploy = people[0]!;
    const first = before.earliest[ploy.id]!;
    // อา. 10 ม.ค. 10:00 + lead 2 ชม. = 12:00 และร้านเปิด 10:00–20:00
    expect(first.toISOString()).toBe(instantAt("2027-01-10", "12:00").toISOString());

    const service = await serviceOf("lawan-atelier", "ตัดผมสั้น");
    await createBooking(deps, {
      tenantSlug: "lawan-atelier",
      serviceId: service.id,
      resourceId: ploy.id,
      startsAt: first.toISOString(),
      customer: customer(),
    });
    const after = await getEarliestByResource(deps, { tenantSlug: "lawan-atelier" });
    if (!after.ok) throw new Error("ต้องสำเร็จ");
    // 12:00–13:00 ถูกจองแล้ว ทรีตเมนต์ 45 นาที (สั้นสุดที่คุณพลอยทำได้) จึงเริ่มได้ที่ 13:00
    expect(after.earliest[ploy.id]!.getTime()).toBeGreaterThan(first.getTime());
  });

  it("ร้านที่ไม่มีอยู่ได้ NOT_FOUND", async () => {
    expect(await getEarliestByResource(deps, { tenantSlug: "no-such" })).toEqual({
      ok: false,
      code: "NOT_FOUND",
    });
  });
});
