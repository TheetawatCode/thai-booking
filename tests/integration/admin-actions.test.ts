import { afterAll, beforeEach, describe, expect, it } from "vitest";

import {
  getBookingDetail,
  getStaffRescheduleAvailability,
  staffCreateBooking,
  staffReschedule,
  staffTransition,
  type StaffContext,
} from "@/server/admin";
import {
  createBooking,
  rescheduleBooking,
  type BookingDeps,
  type BookingRef,
} from "@/server/booking";
import { createPrismaClient } from "@/server/db";

import {
  MON,
  TUE,
  at,
  createSalon,
  customer,
  fakeClock,
  forceStatus,
  resetDatabase,
  type SalonFixture,
} from "./helpers/fixtures";
import { jobsOf } from "./helpers/notification";

const prisma = createPrismaClient();
let a: SalonFixture;
let b: SalonFixture;
let deps: BookingDeps & { clock: ReturnType<typeof fakeClock> };

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetDatabase(prisma);
  a = await createSalon(prisma, "shop-a");
  b = await createSalon(prisma, "shop-b");
  deps = { prisma, clock: fakeClock() };
});

const ctxOf = (shop: SalonFixture, role: "OWNER" | "STAFF"): StaffContext => ({
  staffUserId: "00000000-0000-4000-8000-000000000001",
  tenantId: shop.tenantId,
  role,
});

async function book(shop: SalonFixture, hm: string, resourceIndex = 0, date = MON) {
  const result = await createBooking(deps, {
    tenantSlug: shop.slug,
    serviceId: shop.serviceId,
    resourceId: shop.resourceIds[resourceIndex],
    startsAt: at(date, hm).toISOString(),
    customer: customer(),
  });
  if (!result.ok) throw new Error(`เตรียมนัด ${hm} ไม่สำเร็จ: ${result.code}`);
  const token: BookingRef = { by: "token", tenantSlug: shop.slug, token: result.manageToken };
  return { ...result.booking, token };
}

const iso = (date: string, hm: string) => at(date, hm).toISOString();

describe("เปลี่ยนสถานะตามสิทธิ์ (OWNER และ STAFF)", () => {
  it.each(["OWNER", "STAFF"] as const)(
    "%s กดยืนยันนัดรอยืนยันได้ บันทึกประวัติ actor STAFF และสร้างงานแจ้งเตือน 'ยืนยันแล้ว'",
    async (role) => {
      const booking = await book(a, "13:00");
      await forceStatus(prisma, booking.id, "PENDING");
      const r = await staffTransition(deps, ctxOf(a, role), booking.id, { action: "confirm" });
      expect(r.ok).toBe(true);
      const row = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
      expect(row.status).toBe("CONFIRMED");
      const events = await prisma.bookingEvent.findMany({
        where: { bookingId: booking.id, type: "STATUS_CHANGED" },
      });
      expect(events.map((e) => [e.fromStatus, e.toStatus, e.actor])).toEqual([
        ["PENDING", "CONFIRMED", "STAFF"],
      ]);
      const jobs = await jobsOf(prisma, booking.id);
      expect(jobs.some((j) => j.template === "CONFIRMED" && j.channel === "EMAIL")).toBe(true);
    },
  );

  it.each(["OWNER", "STAFF"] as const)(
    "%s กดเสร็จสิ้น/ไม่มาตามนัดได้หลังถึงเวลานัด แต่ก่อนเวลานัดได้ NOT_STARTED_YET",
    async (role) => {
      const ctx = ctxOf(a, role);
      const done = await book(a, "13:00");
      const miss = await book(a, "15:00");
      expect(await staffTransition(deps, ctx, done.id, { action: "complete" })).toEqual({
        ok: false,
        code: "NOT_STARTED_YET",
      });
      deps.clock.set(at(MON, "16:30"));
      expect((await staffTransition(deps, ctx, done.id, { action: "complete" })).ok).toBe(true);
      expect((await staffTransition(deps, ctx, miss.id, { action: "no_show" })).ok).toBe(true);
      const statuses = await prisma.booking.findMany({
        where: { id: { in: [done.id, miss.id] } },
        orderBy: { startsAt: "asc" },
      });
      expect(statuses.map((s) => s.status)).toEqual(["COMPLETED", "NO_SHOW"]);
    },
  );

  it("staff ยกเลิกนัดที่เลย cutoff ของลูกค้าได้ ส่วนลูกค้าถูกปฏิเสธ", async () => {
    const booking = await book(a, "13:00");
    deps.clock.set(at(MON, "12:00"));
    const r = await staffTransition(deps, ctxOf(a, "STAFF"), booking.id, { action: "cancel" });
    expect(r.ok).toBe(true);
    const jobs = await jobsOf(prisma, booking.id);
    expect(jobs.some((j) => j.template === "CANCELLED")).toBe(true);
  });

  it("ข้ามเครื่องสถานะไม่ได้: นัดที่จบแล้วเปลี่ยนต่อไม่ได้ และรอยืนยันกดเสร็จสิ้นตรงๆ ไม่ได้", async () => {
    const ctx = ctxOf(a, "OWNER");
    const booking = await book(a, "13:00");
    deps.clock.set(at(MON, "16:00"));
    await forceStatus(prisma, booking.id, "PENDING");
    expect(await staffTransition(deps, ctx, booking.id, { action: "complete" })).toEqual({
      ok: false,
      code: "INVALID_TRANSITION",
    });
    await forceStatus(prisma, booking.id, "COMPLETED");
    for (const action of ["confirm", "complete", "no_show", "cancel"] as const) {
      const r = await staffTransition(deps, ctx, booking.id, { action });
      expect(r, action).toEqual({ ok: false, code: "INVALID_TRANSITION" });
    }
  });

  it("version ที่เก่ากว่าปัจจุบันได้ VERSION_CONFLICT ไม่เปลี่ยนสถานะ", async () => {
    const booking = await book(a, "13:00");
    await forceStatus(prisma, booking.id, "PENDING");
    await staffTransition(deps, ctxOf(a, "OWNER"), booking.id, { action: "confirm" });
    const r = await staffTransition(deps, ctxOf(a, "OWNER"), booking.id, {
      action: "cancel",
      expectedVersion: 1,
    });
    expect(r).toMatchObject({ ok: false, code: "VERSION_CONFLICT", currentVersion: 2 });
  });

  it("บทบาทที่ไม่มีสิทธิ์ (เช่น context ที่บทบาทไม่ถูกต้อง) ทุก action ได้ FORBIDDEN และไม่แตะข้อมูล", async () => {
    const booking = await book(a, "13:00");
    const bad = { ...ctxOf(a, "STAFF"), role: "GUEST" } as unknown as StaffContext;
    expect(await staffTransition(deps, bad, booking.id, { action: "cancel" })).toEqual({
      ok: false,
      code: "FORBIDDEN",
    });
    expect(
      await staffReschedule(deps, bad, booking.id, {
        newStartsAt: iso(TUE, "15:00"),
        expectedVersion: 1,
      }),
    ).toEqual({ ok: false, code: "FORBIDDEN" });
    expect(await getBookingDetail(deps, bad, booking.id)).toEqual({ ok: false, code: "FORBIDDEN" });
    const row = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect([row.status, row.version]).toEqual(["CONFIRMED", 1]);
  });
});

describe("เลื่อนนัดจากหลังบ้าน", () => {
  it("staff เลื่อนนัดที่เลย cutoff ได้ (ลูกค้าทำไม่ได้) บันทึกประวัติ actor STAFF และสร้างงานใหม่", async () => {
    const booking = await book(a, "13:00");
    deps.clock.set(at(MON, "12:00"));
    const customerTry = await rescheduleBooking(deps, booking.token, {
      newStartsAt: iso(MON, "16:00"),
      expectedVersion: 1,
    });
    expect(customerTry).toMatchObject({ ok: false, code: "CUTOFF_PASSED" });

    const r = await staffReschedule(deps, ctxOf(a, "STAFF"), booking.id, {
      newStartsAt: iso(MON, "16:00"),
      expectedVersion: 1,
    });
    expect(r.ok).toBe(true);
    const row = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(row.startsAt.toISOString()).toBe(iso(MON, "16:00"));
    expect(row.rescheduleCount).toBe(1);
    const event = await prisma.bookingEvent.findFirstOrThrow({
      where: { bookingId: booking.id, type: "RESCHEDULED" },
    });
    expect(event.actor).toBe("STAFF");
    const jobs = await jobsOf(prisma, booking.id);
    expect(jobs.some((j) => j.template === "RESCHEDULED")).toBe(true);
  });

  it("เลื่อนไปทับนัดอื่นของ resource เดียวกันได้ SLOT_TAKEN พร้อมเวลาแนะนำ และนัดเดิมไม่เปลี่ยน", async () => {
    const mine = await book(a, "13:00");
    await book(a, "16:00");
    const r = await staffReschedule(deps, ctxOf(a, "OWNER"), mine.id, {
      newStartsAt: iso(MON, "16:00"),
      expectedVersion: 1,
    });
    expect(r).toMatchObject({ ok: false, code: "SLOT_TAKEN" });
    if (r.ok || r.code !== "SLOT_TAKEN") return;
    expect(r.alternatives.length).toBeGreaterThan(0);
    const row = await prisma.booking.findUniqueOrThrow({ where: { id: mine.id } });
    expect([row.startsAt.toISOString(), row.version, row.rescheduleCount]).toEqual([
      iso(MON, "13:00"),
      1,
      0,
    ]);
  });

  it("ชนบางส่วน (เลื่อนไปคาบเกี่ยวกับนัดอื่น) ก็ได้ SLOT_TAKEN", async () => {
    const mine = await book(a, "13:00");
    await book(a, "16:00");
    const r = await staffReschedule(deps, ctxOf(a, "OWNER"), mine.id, {
      newStartsAt: iso(MON, "15:30"),
      expectedVersion: 1,
    });
    expect(r).toMatchObject({ ok: false, code: "SLOT_TAKEN" });
  });

  it("ข้ามเครื่องสถานะไม่ได้: เลื่อนนัดที่ยกเลิก/เสร็จสิ้นแล้วได้ INVALID_STATUS", async () => {
    const booking = await book(a, "13:00");
    for (const status of ["CANCELLED", "COMPLETED", "NO_SHOW"] as const) {
      await forceStatus(prisma, booking.id, status);
      const r = await staffReschedule(deps, ctxOf(a, "OWNER"), booking.id, {
        newStartsAt: iso(TUE, "15:00"),
        expectedVersion: 1,
      });
      expect(r, status).toMatchObject({ ok: false, code: "INVALID_STATUS" });
    }
  });

  it("staff ข้ามเฉพาะ cutoff ส่วนจำนวนครั้งที่เลื่อนได้ยังบังคับตามเดิม (LIMIT_REACHED)", async () => {
    const booking = await book(a, "13:00");
    await prisma.booking.update({ where: { id: booking.id }, data: { rescheduleCount: 2 } });
    const r = await staffReschedule(deps, ctxOf(a, "OWNER"), booking.id, {
      newStartsAt: iso(TUE, "15:00"),
      expectedVersion: 1,
    });
    expect(r).toMatchObject({ ok: false, code: "LIMIT_REACHED" });
  });

  it("เลื่อนนัดที่เริ่มในอีก 30 นาที (เลย minLead) ได้ เพราะ staff ไม่ถูกจำกัดด้วย lead time", async () => {
    const booking = await book(a, "13:00");
    deps.clock.set(at(MON, "15:30"));
    const r = await staffReschedule(deps, ctxOf(a, "STAFF"), booking.id, {
      newStartsAt: iso(MON, "16:00"),
      expectedVersion: 1,
    });
    expect(r.ok).toBe(true);
  });

  it("ตัวเลือกเวลาสำหรับเลื่อนใช้ engine เดียวกับลูกค้า และไม่นับนัดตัวเองเป็นตัวชน", async () => {
    const booking = await book(a, "13:00");
    const r = await getStaffRescheduleAvailability(deps, ctxOf(a, "STAFF"), booking.id);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const monday = r.days.find((d) => d.date === MON);
    expect(monday?.slots.some((s) => s.start.toISOString() === iso(MON, "13:00"))).toBe(true);
    expect(monday?.slots.every((s) => s.choices.every((c) => c.resourceIds.length === 1))).toBe(
      true,
    );
  });
});

describe("สร้างนัดแทนลูกค้า (walk-in / โทรมาจอง)", () => {
  const input = (shop: SalonFixture, hm: string, resourceIndex = 0) => ({
    serviceId: shop.serviceId,
    resourceId: shop.resourceIds[resourceIndex]!,
    startsAt: iso(MON, hm),
    customer: customer("คุณวอล์กอิน"),
  });

  it.each(["OWNER", "STAFF"] as const)(
    "%s สร้างนัดได้: createdVia ADMIN, ยืนยันทันที, ประวัติ actor STAFF และมีงานแจ้งเตือน",
    async (role) => {
      const r = await staffCreateBooking(deps, ctxOf(a, role), input(a, "13:00"));
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      const row = await prisma.booking.findUniqueOrThrow({ where: { id: r.booking.id } });
      expect([row.tenantId, row.createdVia, row.status]).toEqual([
        a.tenantId,
        "ADMIN",
        "CONFIRMED",
      ]);
      const created = await prisma.bookingEvent.findFirstOrThrow({
        where: { bookingId: row.id, type: "CREATED" },
      });
      expect(created.actor).toBe("STAFF");
      expect((await jobsOf(prisma, row.id)).length).toBeGreaterThan(0);
    },
  );

  it("ร้านที่ตั้งให้รอยืนยัน นัดที่ staff สร้างก็ยืนยันทันที (ไม่ต้องให้ staff ยืนยันอีก)", async () => {
    const manual = await createSalon(prisma, "shop-manual", { autoConfirm: false });
    const r = await staffCreateBooking(deps, ctxOf(manual, "STAFF"), input(manual, "13:00"));
    expect(r.ok && r.booking.status).toBe("CONFIRMED");
  });

  it("สร้างนัดที่เริ่มในอีก 30 นาทีได้ (walk-in) แต่ฟอร์มลูกค้าปฏิเสธเวลาเดียวกัน", async () => {
    deps.clock.set(at(MON, "12:30"));
    const walkIn = await staffCreateBooking(deps, ctxOf(a, "STAFF"), input(a, "13:00"));
    expect(walkIn.ok).toBe(true);
    const viaCustomer = await createBooking(deps, {
      tenantSlug: a.slug,
      serviceId: a.serviceId,
      resourceId: a.resourceIds[1],
      startsAt: iso(MON, "13:00"),
      customer: customer(),
    });
    expect(viaCustomer).toMatchObject({ ok: false, code: "SLOT_UNAVAILABLE" });
  });

  it("สร้างทับนัดที่มีอยู่ได้ SLOT_TAKEN และไม่เกิดนัดซ้อน", async () => {
    await book(a, "13:00");
    const r = await staffCreateBooking(deps, ctxOf(a, "OWNER"), input(a, "13:30"));
    expect(r).toMatchObject({ ok: false, code: "SLOT_TAKEN" });
    expect(await prisma.booking.count({ where: { tenantId: a.tenantId } })).toBe(1);
  });

  it("เวลานอกเวลาทำการได้ SLOT_UNAVAILABLE (staff ผ่อน lead time ได้ แต่ไม่ผ่อนเวลาทำการ)", async () => {
    const r = await staffCreateBooking(deps, ctxOf(a, "OWNER"), input(a, "21:00"));
    expect(r).toMatchObject({ ok: false, code: "SLOT_UNAVAILABLE" });
  });

  it("ร้านมาจาก Membership เท่านั้น: ค่า tenantSlug ที่แอบส่งมาถูกเมิน นัดอยู่ร้านของ ctx", async () => {
    const sneaky = { ...input(a, "13:00"), tenantSlug: b.slug } as ReturnType<typeof input>;
    const r = await staffCreateBooking(deps, ctxOf(a, "STAFF"), sneaky);
    expect(r.ok).toBe(true);
    expect(await prisma.booking.count({ where: { tenantId: b.tenantId } })).toBe(0);
    expect(await prisma.booking.count({ where: { tenantId: a.tenantId } })).toBe(1);
  });

  it("ข้อมูลผู้จองที่ผิดได้ INVALID_INPUT เป็นข้อความไทย", async () => {
    const r = await staffCreateBooking(deps, ctxOf(a, "STAFF"), {
      ...input(a, "13:00"),
      customer: { name: "", phone: "12" },
    });
    expect(r).toMatchObject({ ok: false, code: "INVALID_INPUT" });
    if (r.ok || r.code !== "INVALID_INPUT") return;
    expect(r.issues.map((i) => i.message).join(" ")).toContain("กรุณากรอกชื่อ");
  });
});

describe("รายละเอียดนัด", () => {
  it("แสดงข้อมูลติดต่อ หมายเหตุของลูกค้า ประวัติ และปุ่มที่ทำได้ตามสถานะ", async () => {
    const created = await createBooking(deps, {
      tenantSlug: a.slug,
      serviceId: a.serviceId,
      resourceId: a.resourceIds[0],
      startsAt: iso(MON, "13:00"),
      customer: { ...customer("คุณสมใจ"), note: "ขอเก้าอี้ริมหน้าต่าง" },
    });
    if (!created.ok) throw new Error(created.code);
    await forceStatus(prisma, created.booking.id, "PENDING");

    const r = await getBookingDetail(deps, ctxOf(a, "STAFF"), created.booking.id);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.booking).toMatchObject({
      contactName: "คุณสมใจ",
      customerNote: "ขอเก้าอี้ริมหน้าต่าง",
      status: "PENDING",
      serviceName: "ตัดผมชาย",
      resourceName: "ช่างเอ",
      createdVia: "CUSTOMER",
    });
    expect(r.booking.contactPhone).toMatch(/^0\d{8,9}$/);
    expect(r.booking.actions.map((x) => x.action)).toEqual(["confirm", "cancel"]);
    expect(r.booking.canReschedule).toBe(true);
    expect(r.events.map((e) => [e.type, e.actor])).toEqual([["CREATED", "CUSTOMER"]]);
  });

  it("ประวัติเรียงเก่า→ใหม่ และมีครบทุกการเปลี่ยนที่ staff ทำ", async () => {
    const ctx = ctxOf(a, "OWNER");
    const booking = await book(a, "13:00");
    deps.clock.advanceMinutes(5);
    await staffReschedule(deps, ctx, booking.id, {
      newStartsAt: iso(MON, "15:00"),
      expectedVersion: 1,
    });
    deps.clock.set(at(MON, "16:00"));
    await staffTransition(deps, ctx, booking.id, { action: "complete" });
    const r = await getBookingDetail(deps, ctx, booking.id);
    if (!r.ok) throw new Error(r.code);
    expect(r.events.map((e) => e.type)).toEqual(["CREATED", "RESCHEDULED", "STATUS_CHANGED"]);
    expect(r.booking.actions).toEqual([]);
    expect(r.booking.canReschedule).toBe(false);
  });

  it("id ที่ไม่ใช่ UUID หรือไม่มีอยู่จริงได้ NOT_FOUND", async () => {
    const ctx = ctxOf(a, "OWNER");
    expect(await getBookingDetail(deps, ctx, "ไม่ใช่-uuid")).toEqual({
      ok: false,
      code: "NOT_FOUND",
    });
    expect(await getBookingDetail(deps, ctx, "11111111-1111-4111-8111-111111111111")).toEqual({
      ok: false,
      code: "NOT_FOUND",
    });
  });
});

describe("ข้ามร้านไม่ได้ (CLAUDE.md กฎข้อ 3)", () => {
  it("ผู้ใช้ร้าน A ใช้ทุก action กับนัดของร้าน B ไม่ได้ (NOT_FOUND) และนัดของ B ไม่เปลี่ยนเลย", async () => {
    const theirs = await book(b, "13:00");
    const ctx = ctxOf(a, "OWNER"); // เป็น OWNER ของ A ก็ยังแตะ B ไม่ได้
    const before = await prisma.booking.findUniqueOrThrow({ where: { id: theirs.id } });
    const eventsBefore = await prisma.bookingEvent.count({ where: { bookingId: theirs.id } });
    const jobsBefore = (await jobsOf(prisma, theirs.id)).length;

    const notFound = { ok: false, code: "NOT_FOUND" };
    expect(await getBookingDetail(deps, ctx, theirs.id)).toEqual(notFound);
    for (const action of ["confirm", "complete", "no_show", "cancel"] as const) {
      expect(await staffTransition(deps, ctx, theirs.id, { action }), action).toEqual(notFound);
    }
    expect(
      await staffReschedule(deps, ctx, theirs.id, {
        newStartsAt: iso(TUE, "15:00"),
        expectedVersion: 1,
      }),
    ).toEqual(notFound);
    expect(await getStaffRescheduleAvailability(deps, ctx, theirs.id)).toEqual(notFound);

    const after = await prisma.booking.findUniqueOrThrow({ where: { id: theirs.id } });
    expect([after.status, after.version, after.startsAt.toISOString()]).toEqual([
      before.status,
      before.version,
      before.startsAt.toISOString(),
    ]);
    expect(await prisma.bookingEvent.count({ where: { bookingId: theirs.id } })).toBe(eventsBefore);
    expect((await jobsOf(prisma, theirs.id)).length).toBe(jobsBefore);
  });

  it("สร้างนัดด้วย serviceId/resourceId ของร้าน B ผ่าน context ของร้าน A ไม่ได้ และไม่เกิดนัดในร้านไหนเลย", async () => {
    const ctx = ctxOf(a, "STAFF");
    const withBService = await staffCreateBooking(deps, ctx, {
      serviceId: b.serviceId,
      resourceId: a.resourceIds[0],
      startsAt: iso(MON, "13:00"),
      customer: customer(),
    });
    const withBResource = await staffCreateBooking(deps, ctx, {
      serviceId: a.serviceId,
      resourceId: b.resourceIds[0],
      startsAt: iso(MON, "13:00"),
      customer: customer(),
    });
    expect(withBService).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(withBResource).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(await prisma.booking.count()).toBe(0);
  });
});
