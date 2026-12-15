/**
 * งานแจ้งเตือนถูกสร้างใน transaction เดียวกับการเปลี่ยนนัด (Spec §9.1–9.2, CLAUDE.md กฎข้อ 4)
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { createPrismaClient } from "@/server/db";
import {
  cancelBooking,
  createBooking,
  rescheduleBooking,
  transitionStatus,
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
import { jobsOf } from "./helpers/notification";

const prisma = createPrismaClient();
let salon: SalonFixture;
let deps: BookingDeps & { clock: ReturnType<typeof fakeClock> };

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetDatabase(prisma);
  salon = await createSalon(prisma);
  deps = { prisma, clock: fakeClock() }; // อา. 10 ม.ค. 2570 10:00 เวลาไทย
});

async function book(
  hm = "13:00",
  who: { name: string; phone: string; email?: string } = customer(),
  slug = salon.slug,
) {
  const result = await createBooking(deps, {
    tenantSlug: slug,
    serviceId: salon.serviceId,
    resourceId: salon.resourceIds[0],
    startsAt: at(MON, hm).toISOString(),
    customer: who,
  });
  if (!result.ok) throw new Error(result.code);
  const ref: BookingRef = { by: "token", tenantSlug: salon.slug, token: result.manageToken };
  const staff = { by: "staff", tenantId: salon.tenantId, bookingId: result.booking.id } as const;
  return { ...result.booking, ref, staff };
}

const brief = (jobs: Awaited<ReturnType<typeof jobsOf>>) =>
  jobs.map((j) => `${j.template}:${j.channel}:${j.status}@${j.sendAt.toISOString()}`);

/** ทำให้การ INSERT NotificationJob ล้มชั่วคราว เพื่อพิสูจน์ว่าอยู่ใน transaction เดียวกับนัด */
async function withJobInsertFailing(fn: () => Promise<unknown>) {
  await prisma.$executeRawUnsafe(
    `ALTER TABLE "NotificationJob" ADD CONSTRAINT test_block_jobs CHECK (false) NOT VALID`,
  );
  try {
    await fn();
  } finally {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "NotificationJob" DROP CONSTRAINT IF EXISTS test_block_jobs`,
    );
  }
}

describe("จองแล้วได้งานครบตาม Spec §9.1 (นาฬิกาจำลอง)", () => {
  it("นัด จ. 11 ม.ค. 13:00 ได้อีเมลยืนยันทันที เตือน 24 ชม. (อา. 13:00) และ 2 ชม. (จ. 11:00) ตามเวลาไทย", async () => {
    const b = await book();
    expect(brief(await jobsOf(prisma, b.id))).toEqual([
      `BOOKED:EMAIL:PENDING@${deps.clock.now().toISOString()}`,
      `REMINDER_24H:EMAIL:PENDING@${at("2027-01-10", "13:00").toISOString()}`,
      `REMINDER_24H:LINE:PENDING@${at("2027-01-10", "13:00").toISOString()}`,
      `REMINDER_2H:LINE:PENDING@${at(MON, "11:00").toISOString()}`,
    ]);
    // 24 ชม. ก่อนนัด 13:00 เวลาไทย = 06:00 UTC ของวันก่อน
    expect(at("2027-01-10", "13:00").toISOString()).toBe("2027-01-10T06:00:00.000Z");
  });

  it("idempotencyKey เป็น {bookingId}:{template}:{channel}:{startsAt ISO} และงานเป็นของร้านนั้น", async () => {
    const b = await book();
    for (const job of await jobsOf(prisma, b.id)) {
      expect(job.idempotencyKey).toBe(
        `${b.id}:${job.template}:${job.channel}:${b.startsAt.toISOString()}`,
      );
      expect(job.tenantId).toBe(salon.tenantId);
      expect(job.attempts).toBe(0);
    }
  });

  it("ไม่กรอกอีเมลจะไม่มีงานอีเมล", async () => {
    const { name, phone } = customer();
    const b = await book("13:00", { name, phone });
    const jobs = await jobsOf(prisma, b.id);
    expect(jobs.map((j) => j.channel)).toEqual(["LINE", "LINE"]);
  });

  it("ร้านที่ต้องยืนยันก่อน ได้ข้อความรับคำขอ และได้การเตือนหลังร้านยืนยัน", async () => {
    await createSalon(prisma, "pending-salon", { autoConfirm: false });
    const tenant = await prisma.tenant.findUniqueOrThrow({ where: { slug: "pending-salon" } });
    const service = await prisma.service.findFirstOrThrow({ where: { tenantId: tenant.id } });
    const resource = await prisma.resource.findFirstOrThrow({
      where: { tenantId: tenant.id },
      orderBy: { sortOrder: "asc" },
    });
    const created = await createBooking(deps, {
      tenantSlug: "pending-salon",
      serviceId: service.id,
      resourceId: resource.id,
      startsAt: at(MON, "13:00").toISOString(),
      customer: customer(),
    });
    if (!created.ok) throw new Error(created.code);
    expect(brief(await jobsOf(prisma, created.booking.id))).toEqual([
      `REQUESTED:EMAIL:PENDING@${deps.clock.now().toISOString()}`,
    ]);

    deps.clock.advanceMinutes(30);
    const confirmed = await transitionStatus(
      deps,
      { by: "staff", tenantId: tenant.id, bookingId: created.booking.id },
      { action: "confirm" },
    );
    expect(confirmed.ok).toBe(true);
    expect(brief(await jobsOf(prisma, created.booking.id))).toEqual([
      `REQUESTED:EMAIL:PENDING@${at("2027-01-10", "10:00").toISOString()}`,
      `CONFIRMED:EMAIL:PENDING@${at("2027-01-10", "10:30").toISOString()}`,
      `REMINDER_24H:EMAIL:PENDING@${at("2027-01-10", "13:00").toISOString()}`,
      `REMINDER_24H:LINE:PENDING@${at("2027-01-10", "13:00").toISOString()}`,
      `REMINDER_2H:LINE:PENDING@${at(MON, "11:00").toISOString()}`,
    ]);
  });

  it("จองไม่สำเร็จ (SLOT_TAKEN) ไม่มีงานแจ้งเตือนเกิดขึ้น", async () => {
    await book();
    const before = await prisma.notificationJob.count();
    const again = await createBooking(deps, {
      tenantSlug: salon.slug,
      serviceId: salon.serviceId,
      resourceId: salon.resourceIds[0],
      startsAt: at(MON, "13:00").toISOString(),
      customer: customer(),
    });
    expect(again).toMatchObject({ ok: false, code: "SLOT_TAKEN" });
    expect(await prisma.notificationJob.count()).toBe(before);
  });
});

describe("งานแจ้งเตือนอยู่ใน transaction เดียวกับนัด", () => {
  it("ถ้าสร้างงานไม่ได้ การจองทั้งหมดถูก rollback (ไม่มีนัด ลูกค้า หรือ BookingEvent ค้าง)", async () => {
    await withJobInsertFailing(async () => {
      await expect(book()).rejects.toThrow();
    });
    expect(await prisma.booking.count()).toBe(0);
    expect(await prisma.customer.count()).toBe(0);
    expect(await prisma.bookingEvent.count()).toBe(0);
  });

  it("ถ้าสร้างงานไม่ได้ การเลื่อนนัดถูก rollback (เวลาเดิม version เดิม งานเดิมยัง PENDING)", async () => {
    const b = await book();
    await withJobInsertFailing(async () => {
      await expect(
        rescheduleBooking(deps, b.ref, {
          newStartsAt: at(TUE, "15:00").toISOString(),
          expectedVersion: 1,
        }),
      ).rejects.toThrow();
    });
    const row = await prisma.booking.findUniqueOrThrow({ where: { id: b.id } });
    expect(row).toMatchObject({ startsAt: at(MON, "13:00"), version: 1 });
    const jobs = await jobsOf(prisma, b.id);
    expect(jobs.every((j) => j.status === "PENDING")).toBe(true);
  });

  it("ถ้าสร้างงานไม่ได้ การยกเลิกนัดถูก rollback", async () => {
    const b = await book();
    await withJobInsertFailing(async () => {
      await expect(cancelBooking(deps, b.ref, {})).rejects.toThrow();
    });
    const row = await prisma.booking.findUniqueOrThrow({ where: { id: b.id } });
    expect(row.status).toBe("CONFIRMED");
  });
});

describe("เลื่อนนัด", () => {
  it("งานเตือนเดิมเป็น CANCELLED และงานใหม่มีเวลาตามนัดใหม่", async () => {
    const b = await book();
    deps.clock.advanceMinutes(15);
    const result = await rescheduleBooking(deps, b.ref, {
      newStartsAt: at(TUE, "15:00").toISOString(),
      expectedVersion: 1,
    });
    expect(result.ok).toBe(true);

    const now = deps.clock.now().toISOString();
    const newStart = at(TUE, "15:00").toISOString();
    const jobs = await jobsOf(prisma, b.id);
    expect(brief(jobs)).toEqual([
      // ข้อความยืนยันการจองที่ยังไม่ส่งไม่ใช่การเตือน จึงยังส่งตามปกติ
      `BOOKED:EMAIL:PENDING@${at("2027-01-10", "10:00").toISOString()}`,
      `RESCHEDULED:EMAIL:PENDING@${now}`,
      `REMINDER_24H:EMAIL:CANCELLED@${at("2027-01-10", "13:00").toISOString()}`,
      `REMINDER_24H:LINE:CANCELLED@${at("2027-01-10", "13:00").toISOString()}`,
      `REMINDER_2H:LINE:CANCELLED@${at(MON, "11:00").toISOString()}`,
      `REMINDER_24H:EMAIL:PENDING@${at(MON, "15:00").toISOString()}`,
      `REMINDER_24H:LINE:PENDING@${at(MON, "15:00").toISOString()}`,
      `REMINDER_2H:LINE:PENDING@${at(TUE, "13:00").toISOString()}`,
    ]);
    for (const job of jobs.filter((j) => j.status === "PENDING" && j.template !== "BOOKED")) {
      expect(job.idempotencyKey.endsWith(`:${newStart}`)).toBe(true);
    }
  });

  it("เลื่อนไปแล้วเลื่อนกลับเวลาเดิม งานเตือนเดิมกลับมา PENDING โดยไม่มีงานซ้ำ", async () => {
    const b = await book();
    const moved = await rescheduleBooking(deps, b.ref, {
      newStartsAt: at(TUE, "15:00").toISOString(),
      expectedVersion: 1,
    });
    expect(moved.ok).toBe(true);
    const back = await rescheduleBooking(deps, b.ref, {
      newStartsAt: at(MON, "13:00").toISOString(),
      expectedVersion: 2,
    });
    expect(back.ok).toBe(true);

    const pending = (await jobsOf(prisma, b.id)).filter(
      (j) => j.status === "PENDING" && j.template.startsWith("REMINDER"),
    );
    expect(brief(pending)).toEqual([
      `REMINDER_24H:EMAIL:PENDING@${at("2027-01-10", "13:00").toISOString()}`,
      `REMINDER_24H:LINE:PENDING@${at("2027-01-10", "13:00").toISOString()}`,
      `REMINDER_2H:LINE:PENDING@${at(MON, "11:00").toISOString()}`,
    ]);
    const keys = (await jobsOf(prisma, b.id)).map((j) => j.idempotencyKey);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("งานเตือนที่ส่งไปแล้วไม่ถูกส่งซ้ำ แม้เลื่อนกลับมาเวลาเดิม", async () => {
    const b = await book();
    await prisma.notificationJob.updateMany({
      where: { bookingId: b.id, template: "REMINDER_24H", channel: "EMAIL" },
      data: { status: "SENT", sentAt: deps.clock.now() },
    });
    await rescheduleBooking(deps, b.ref, {
      newStartsAt: at(TUE, "15:00").toISOString(),
      expectedVersion: 1,
    });
    await rescheduleBooking(deps, b.ref, {
      newStartsAt: at(MON, "13:00").toISOString(),
      expectedVersion: 2,
    });
    const sent = await prisma.notificationJob.findFirstOrThrow({
      where: {
        bookingId: b.id,
        template: "REMINDER_24H",
        channel: "EMAIL",
        sendAt: at("2027-01-10", "13:00"),
      },
    });
    expect(sent.status).toBe("SENT");
  });
});

describe("ยกเลิกและจบนัด", () => {
  it("ยกเลิกนัดแล้วงานที่ค้างอยู่ทั้งหมดถูกยกเลิก และมีข้อความแจ้งยกเลิก", async () => {
    const b = await book();
    await prisma.notificationJob.updateMany({
      where: { bookingId: b.id, template: "BOOKED" },
      data: { status: "SENT", sentAt: deps.clock.now() },
    });
    deps.clock.advanceMinutes(5);
    const result = await cancelBooking(deps, b.ref, { reason: "ติดธุระ" });
    expect(result.ok).toBe(true);

    expect(brief(await jobsOf(prisma, b.id))).toEqual([
      `BOOKED:EMAIL:SENT@${at("2027-01-10", "10:00").toISOString()}`,
      `CANCELLED:EMAIL:PENDING@${at("2027-01-10", "10:05").toISOString()}`,
      `REMINDER_24H:EMAIL:CANCELLED@${at("2027-01-10", "13:00").toISOString()}`,
      `REMINDER_24H:LINE:CANCELLED@${at("2027-01-10", "13:00").toISOString()}`,
      `REMINDER_2H:LINE:CANCELLED@${at(MON, "11:00").toISOString()}`,
    ]);
  });

  it("ร้านยกเลิกนัดก็ยกเลิกงานที่ค้างทั้งหมดเช่นกัน", async () => {
    const b = await book();
    const result = await transitionStatus(deps, b.staff, { action: "cancel" });
    expect(result.ok).toBe(true);
    // ข้อความยืนยันการจองที่ยังไม่ได้ส่งก็ถูกยกเลิกด้วย ลูกค้าจะได้แค่ข้อความแจ้งยกเลิก
    const pending = (await jobsOf(prisma, b.id)).filter((j) => j.status === "PENDING");
    expect(pending.map((j) => j.template)).toEqual(["CANCELLED"]);
  });

  it("นัดที่เสร็จแล้ว (complete) งานเตือนที่ค้างถูกยกเลิก และไม่มีข้อความใหม่", async () => {
    const b = await book();
    deps.clock.set(at(MON, "13:00"));
    const before = await prisma.notificationJob.count({ where: { bookingId: b.id } });
    const result = await transitionStatus(deps, b.staff, { action: "complete" });
    expect(result.ok).toBe(true);
    const jobs = await jobsOf(prisma, b.id);
    expect(jobs).toHaveLength(before);
    expect(
      jobs.filter((j) => j.template.startsWith("REMINDER")).every((j) => j.status === "CANCELLED"),
    ).toBe(true);
  });
});
