import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { BOOKING_STATUSES, type BookingAction, type BookingStatus } from "@/domain/booking";
import { createPrismaClient } from "@/server/db";
import {
  cancelBooking,
  createBooking,
  transitionStatus,
  type BookingDeps,
  type BookingRef,
} from "@/server/booking";

import {
  MON,
  at,
  createSalon,
  customer,
  fakeClock,
  forceStatus,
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

async function book(hm = "13:00") {
  const result = await createBooking(deps, {
    tenantSlug: salon.slug,
    serviceId: salon.serviceId,
    resourceId: salon.resourceIds[0],
    startsAt: at(MON, hm).toISOString(),
    customer: customer(),
  });
  if (!result.ok) throw new Error(result.code);
  const token: BookingRef = { by: "token", tenantSlug: salon.slug, token: result.manageToken };
  const staff = { by: "staff", tenantId: salon.tenantId, bookingId: result.booking.id } as const;
  return { ...result.booking, token, staff };
}

// ตาราง Spec §6.3
const ALLOWED: Record<string, BookingStatus> = {
  "PENDING:confirm": "CONFIRMED",
  "PENDING:cancel": "CANCELLED",
  "CONFIRMED:complete": "COMPLETED",
  "CONFIRMED:no_show": "NO_SHOW",
  "CONFIRMED:cancel": "CANCELLED",
};
const ACTIONS: BookingAction[] = ["confirm", "complete", "no_show", "cancel"];
const matrix = BOOKING_STATUSES.flatMap((from) => ACTIONS.map((action) => ({ from, action })));

describe("transitionStatus: เครื่องสถานะกับฐานข้อมูลจริง", () => {
  it.each(matrix)("$from + $action เป็นไปตามเครื่องสถานะ", async ({ from, action }) => {
    const b = await book();
    await forceStatus(prisma, b.id, from);
    deps.clock.set(at(MON, "13:00")); // ถึงเวลาเริ่มนัดแล้ว complete/no_show จึงทำได้

    const result = await transitionStatus(deps, b.staff, { action });
    const row = await prisma.booking.findUniqueOrThrow({ where: { id: b.id } });
    const events = await prisma.bookingEvent.findMany({
      where: { bookingId: b.id, type: "STATUS_CHANGED" },
    });
    const expected = ALLOWED[`${from}:${action}`];

    if (expected) {
      expect(result).toMatchObject({ ok: true, booking: { status: expected, version: 2 } });
      expect(row.status).toBe(expected);
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({ fromStatus: from, toStatus: expected, actor: "STAFF" });
    } else {
      expect(result).toMatchObject({ ok: false, code: "INVALID_TRANSITION" });
      expect(row.status).toBe(from);
      expect(row.version).toBe(1);
      expect(events).toHaveLength(0);
    }
  });

  it("complete ก่อนเวลาเริ่มนัดถูกปฏิเสธด้วย NOT_STARTED_YET", async () => {
    const b = await book();
    deps.clock.set(at(MON, "12:59"));
    const result = await transitionStatus(deps, b.staff, { action: "complete" });
    expect(result).toMatchObject({ ok: false, code: "NOT_STARTED_YET" });
  });

  it("version ไม่ตรงได้ VERSION_CONFLICT", async () => {
    const b = await book();
    const result = await transitionStatus(deps, b.staff, { action: "cancel", expectedVersion: 7 });
    expect(result).toMatchObject({ ok: false, code: "VERSION_CONFLICT", currentVersion: 1 });
  });

  it("พนักงานร้านอื่นเปลี่ยนสถานะไม่ได้", async () => {
    const b = await book();
    const other = await createSalon(prisma, "other-salon");
    const result = await transitionStatus(
      deps,
      { by: "staff", tenantId: other.tenantId, bookingId: b.id },
      { action: "cancel" },
    );
    expect(result).toMatchObject({ ok: false, code: "NOT_FOUND" });
  });

  it("กดเปลี่ยนสถานะพร้อมกันสองครั้ง สำเร็จได้ครั้งเดียว", async () => {
    const b = await book();
    deps.clock.set(at(MON, "13:00"));
    const results = await Promise.all([
      transitionStatus(deps, b.staff, { action: "complete" }),
      transitionStatus(deps, b.staff, { action: "no_show" }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const events = await prisma.bookingEvent.count({
      where: { bookingId: b.id, type: "STATUS_CHANGED" },
    });
    expect(events).toBe(1);
  });
});

describe("cancelBooking", () => {
  it("ลูกค้ายกเลิกก่อน cutoff ได้ บันทึก event และปล่อยช่วงเวลาให้คนอื่นจอง", async () => {
    const b = await book();
    const result = await cancelBooking(deps, b.token, { expectedVersion: 1 });
    expect(result).toMatchObject({ ok: true, booking: { status: "CANCELLED", version: 2 } });

    const event = await prisma.bookingEvent.findFirstOrThrow({
      where: { bookingId: b.id, type: "STATUS_CHANGED" },
    });
    expect(event).toMatchObject({
      fromStatus: "CONFIRMED",
      toStatus: "CANCELLED",
      actor: "CUSTOMER",
    });

    const again = await book();
    expect(again.status).toBe("CONFIRMED");
  });

  it("ลูกค้ายกเลิกหลัง cutoff ไม่ได้ แต่พนักงานยกเลิกได้", async () => {
    const b = await book();
    deps.clock.set(at(MON, "10:01")); // เหลือ 179 นาที < cancelCutoffMin 180
    const byCustomer = await cancelBooking(deps, b.token, {});
    expect(byCustomer).toMatchObject({ ok: false, code: "CUTOFF_PASSED" });
    const byStaff = await cancelBooking(deps, b.staff, {});
    expect(byStaff).toMatchObject({ ok: true, booking: { status: "CANCELLED" } });
  });

  it("ยกเลิกขอบพอดี cutoff ยังทำได้", async () => {
    const b = await book();
    deps.clock.set(at(MON, "10:00"));
    const result = await cancelBooking(deps, b.token, {});
    expect(result.ok).toBe(true);
  });

  it("ยกเลิกซ้ำได้ INVALID_STATUS", async () => {
    const b = await book();
    await cancelBooking(deps, b.token, {});
    const again = await cancelBooking(deps, b.token, {});
    expect(again).toMatchObject({ ok: false, code: "INVALID_STATUS" });
  });
});
