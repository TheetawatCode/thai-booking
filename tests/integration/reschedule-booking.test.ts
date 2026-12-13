import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { createPrismaClient } from "@/server/db";
import {
  cancelBooking,
  createBooking,
  rescheduleBooking,
  type BookingDeps,
  type BookingRef,
} from "@/server/booking";

import {
  MON,
  TUE,
  at,
  createSalon,
  customer,
  fakeClock,
  resetDatabase,
  type SalonFixture,
} from "./helpers/fixtures";

const prisma = createPrismaClient();
let salon: SalonFixture;
let deps: BookingDeps & { clock: ReturnType<typeof fakeClock> };

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetDatabase(prisma);
  salon = await createSalon(prisma);
  deps = { prisma, clock: fakeClock() };
});

async function book(hm: string, resourceIndex = 0, date = MON) {
  const result = await createBooking(deps, {
    tenantSlug: salon.slug,
    serviceId: salon.serviceId,
    resourceId: salon.resourceIds[resourceIndex],
    startsAt: at(date, hm).toISOString(),
    customer: customer(),
  });
  if (!result.ok) throw new Error(`เตรียมนัด ${hm} ไม่สำเร็จ: ${result.code}`);
  const ref: BookingRef = { by: "token", tenantSlug: salon.slug, token: result.manageToken };
  return { ...result.booking, ref };
}

const iso = (date: string, hm: string) => at(date, hm).toISOString();

describe("rescheduleBooking: เลื่อนนัด", () => {
  it("เลื่อนไปช่วงว่างได้ เปลี่ยนเวลา blockedRange เพิ่ม rescheduleCount และ version", async () => {
    const b = await book("13:00");
    const result = await rescheduleBooking(deps, b.ref, {
      newStartsAt: iso(TUE, "15:00"),
      expectedVersion: 1,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.booking).toMatchObject({ status: "CONFIRMED", rescheduleCount: 1, version: 2 });
    expect(result.booking.startsAt.toISOString()).toBe(iso(TUE, "15:00"));
    expect(result.booking.endsAt.toISOString()).toBe(iso(TUE, "16:00"));

    const [range] = await prisma.$queryRaw<{ lower: Date; upper: Date }[]>`
      SELECT lower("blockedRange") AS lower, upper("blockedRange") AS upper
      FROM "Booking" WHERE id = ${b.id}::uuid`;
    expect(range.lower.toISOString()).toBe(iso(TUE, "15:00"));
    expect(range.upper.toISOString()).toBe(iso(TUE, "16:15"));
  });

  it("บันทึก BookingEvent ชนิด RESCHEDULED พร้อมเวลาเดิมและเวลาใหม่", async () => {
    const b = await book("13:00");
    await rescheduleBooking(deps, b.ref, { newStartsAt: iso(TUE, "15:00"), expectedVersion: 1 });
    const event = await prisma.bookingEvent.findFirstOrThrow({
      where: { bookingId: b.id, type: "RESCHEDULED" },
    });
    expect(event.actor).toBe("CUSTOMER");
    expect(event.meta).toEqual({
      fromStartsAt: iso(MON, "13:00"),
      toStartsAt: iso(TUE, "15:00"),
    });
  });

  it("เลื่อนไปทับนัดอื่นถูกปฏิเสธด้วย SLOT_TAKEN และนัดเดิมไม่เปลี่ยน", async () => {
    const a = await book("13:00");
    await book("15:00");
    const result = await rescheduleBooking(deps, a.ref, {
      newStartsAt: iso(MON, "15:30"),
      expectedVersion: 1,
    });
    expect(result).toMatchObject({ ok: false, code: "SLOT_TAKEN" });
    if (!result.ok && result.code === "SLOT_TAKEN") {
      expect(result.alternatives).toHaveLength(3);
    }
    const row = await prisma.booking.findUniqueOrThrow({ where: { id: a.id } });
    expect(row.startsAt.toISOString()).toBe(iso(MON, "13:00"));
    expect(row.version).toBe(1);
    expect(row.rescheduleCount).toBe(0);
  });

  it("เลื่อนนัดให้ทับช่วงเดิมของตัวเองบางส่วนได้ (ไม่นับตัวเองเป็นนัดที่ชน)", async () => {
    const b = await book("13:00");
    const result = await rescheduleBooking(deps, b.ref, {
      newStartsAt: iso(MON, "13:30"),
      expectedVersion: 1,
    });
    expect(result.ok).toBe(true);
  });

  it("นัดที่ CANCELLED ไม่บังช่วงเวลา: เลื่อนอีกนัดไปทับเวลาของนัดที่ยกเลิกได้", async () => {
    const a = await book("13:00");
    const cancelled = await book("15:00");
    const c = await cancelBooking(deps, cancelled.ref, { expectedVersion: 1 });
    expect(c.ok).toBe(true);

    const result = await rescheduleBooking(deps, a.ref, {
      newStartsAt: iso(MON, "15:00"),
      expectedVersion: 1,
    });
    expect(result.ok).toBe(true);
  });

  it("version ไม่ตรงได้ VERSION_CONFLICT", async () => {
    const b = await book("13:00");
    await rescheduleBooking(deps, b.ref, { newStartsAt: iso(TUE, "15:00"), expectedVersion: 1 });
    const stale = await rescheduleBooking(deps, b.ref, {
      newStartsAt: iso(TUE, "17:00"),
      expectedVersion: 1,
    });
    expect(stale).toMatchObject({ ok: false, code: "VERSION_CONFLICT", currentVersion: 2 });
  });

  it("เลื่อนนัดเดียวกันพร้อมกันด้วย version เดียวกัน สำเร็จ 1 อีกคำขอได้ VERSION_CONFLICT", async () => {
    const b = await book("13:00");
    const results = await Promise.all([
      rescheduleBooking(deps, b.ref, { newStartsAt: iso(TUE, "11:00"), expectedVersion: 1 }),
      rescheduleBooking(deps, b.ref, { newStartsAt: iso(TUE, "16:00"), expectedVersion: 1 }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok && r.code === "VERSION_CONFLICT")).toHaveLength(1);
    const row = await prisma.booking.findUniqueOrThrow({ where: { id: b.id } });
    expect(row.version).toBe(2);
    expect(row.rescheduleCount).toBe(1);
  });

  it("สองนัดเลื่อนไปช่วงว่างเดียวกันพร้อมกัน constraint ให้สำเร็จได้แค่ 1", async () => {
    const a = await book("10:00");
    const b = await book("16:00");
    const results = await Promise.all([
      rescheduleBooking(deps, a.ref, { newStartsAt: iso(TUE, "13:00"), expectedVersion: 1 }),
      rescheduleBooking(deps, b.ref, { newStartsAt: iso(TUE, "13:00"), expectedVersion: 1 }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok && r.code === "SLOT_TAKEN")).toHaveLength(1);
  });

  it("เลื่อนไปเวลาที่ไม่อยู่ในช่วงว่าง (นอกเวลาทำการ) ได้ SLOT_UNAVAILABLE", async () => {
    const b = await book("13:00");
    const result = await rescheduleBooking(deps, b.ref, {
      newStartsAt: iso(TUE, "21:00"),
      expectedVersion: 1,
    });
    expect(result).toMatchObject({ ok: false, code: "SLOT_UNAVAILABLE" });
  });

  it("เลื่อนครบ maxReschedules แล้วได้ LIMIT_REACHED", async () => {
    const b = await book("13:00");
    await rescheduleBooking(deps, b.ref, { newStartsAt: iso(TUE, "11:00"), expectedVersion: 1 });
    await rescheduleBooking(deps, b.ref, { newStartsAt: iso(TUE, "13:00"), expectedVersion: 2 });
    const third = await rescheduleBooking(deps, b.ref, {
      newStartsAt: iso(TUE, "15:00"),
      expectedVersion: 3,
    });
    expect(third).toMatchObject({ ok: false, code: "LIMIT_REACHED" });
  });

  it("ลูกค้าเลื่อนหลัง cutoff ไม่ได้ แต่พนักงานเลื่อนได้", async () => {
    const b = await book("13:00");
    deps.clock.set(at(MON, "10:30")); // เหลือ 150 นาที < rescheduleCutoffMin 180
    const byCustomer = await rescheduleBooking(deps, b.ref, {
      newStartsAt: iso(TUE, "15:00"),
      expectedVersion: 1,
    });
    expect(byCustomer).toMatchObject({ ok: false, code: "CUTOFF_PASSED" });

    const byStaff = await rescheduleBooking(
      deps,
      { by: "staff", tenantId: salon.tenantId, bookingId: b.id },
      { newStartsAt: iso(TUE, "15:00"), expectedVersion: 1 },
    );
    expect(byStaff.ok).toBe(true);
    const event = await prisma.bookingEvent.findFirstOrThrow({
      where: { bookingId: b.id, type: "RESCHEDULED" },
    });
    expect(event.actor).toBe("STAFF");
  });

  it("นัดที่ยกเลิกแล้วเลื่อนไม่ได้ (INVALID_STATUS)", async () => {
    const b = await book("13:00");
    await cancelBooking(deps, b.ref, { expectedVersion: 1 });
    const result = await rescheduleBooking(deps, b.ref, {
      newStartsAt: iso(TUE, "15:00"),
      expectedVersion: 2,
    });
    expect(result).toMatchObject({ ok: false, code: "INVALID_STATUS" });
  });
});

describe("manage token", () => {
  it("token ผิดหรือใช้กับ slug ร้านอื่นหาไม่เจอ", async () => {
    const b = await book("13:00");
    const other = await createSalon(prisma, "other-salon");
    const wrongToken = await cancelBooking(
      deps,
      { ...b.ref, by: "token", token: "x".repeat(43) },
      {},
    );
    expect(wrongToken).toMatchObject({ ok: false, code: "NOT_FOUND" });
    const wrongTenant = await cancelBooking(deps, { ...b.ref, tenantSlug: other.slug }, {});
    expect(wrongTenant).toMatchObject({ ok: false, code: "NOT_FOUND" });
  });

  it("พนักงานของร้านอื่นแตะนัดไม่ได้", async () => {
    const b = await book("13:00");
    const other = await createSalon(prisma, "other-salon");
    const result = await cancelBooking(
      deps,
      { by: "staff", tenantId: other.tenantId, bookingId: b.id },
      {},
    );
    expect(result).toMatchObject({ ok: false, code: "NOT_FOUND" });
  });

  it("token หมดอายุหลังนัดจบไป 7 วัน", async () => {
    const b = await book("13:00");
    // นัดจบ 14:00 ของวันจันทร์ → ใช้ได้ถึง 14:00 ของจันทร์ถัดไปพอดี
    deps.clock.set(at("2027-01-18", "14:00"));
    const stillValid = await cancelBooking(deps, b.ref, {});
    // ยกเลิกไม่ได้เพราะเลย cutoff แต่ token ยังใช้ได้ (ไม่ใช่ TOKEN_EXPIRED)
    expect(stillValid).toMatchObject({ ok: false, code: "CUTOFF_PASSED" });

    deps.clock.set(at("2027-01-18", "14:01"));
    const expired = await cancelBooking(deps, b.ref, {});
    expect(expired).toMatchObject({ ok: false, code: "TOKEN_EXPIRED" });
  });
});
