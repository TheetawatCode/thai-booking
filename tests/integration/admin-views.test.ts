import { afterAll, beforeEach, describe, expect, it } from "vitest";

import {
  getCalendar,
  getDashboard,
  getFailedJobs,
  getInbox,
  getWalkInAvailability,
  getWalkInFormData,
  type StaffContext,
} from "@/server/admin";
import { createBooking, type BookingDeps } from "@/server/booking";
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

const ctxOf = (shop: SalonFixture, role: "OWNER" | "STAFF" = "STAFF"): StaffContext => ({
  staffUserId: "00000000-0000-4000-8000-000000000001",
  tenantId: shop.tenantId,
  role,
});

async function book(
  shop: SalonFixture,
  date: string,
  hm: string,
  resourceIndex = 0,
  name = "คุณสมใจ",
) {
  const result = await createBooking(deps, {
    tenantSlug: shop.slug,
    serviceId: shop.serviceId,
    resourceId: shop.resourceIds[resourceIndex],
    startsAt: at(date, hm).toISOString(),
    customer: customer(name),
  });
  if (!result.ok) throw new Error(`เตรียมนัดไม่สำเร็จ: ${result.code}`);
  return result.booking;
}

describe("ปฏิทินหลังบ้าน", () => {
  it("รายวัน: คืนเฉพาะนัดของวันนั้นในร้านตัวเอง พร้อมชื่อบริการ/resource/ผู้จอง/สถานะ และเวลาเปิด–ปิด", async () => {
    await book(a, MON, "13:00", 0, "คุณสมใจ");
    await book(a, MON, "11:00", 1, "คุณสมชาย");
    await book(a, TUE, "11:00", 0, "คุณวันอังคาร");
    await book(b, MON, "13:00", 0, "คุณร้านบี");

    const r = await getCalendar(deps, ctxOf(a), { date: MON, view: "day" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.date).toBe(MON);
    expect(r.view).toBe("day");
    expect(r.resources.map((x) => x.name)).toEqual(["ช่างเอ", "ช่างบี"]);
    expect(r.bookings.map((x) => x.contactName).toSorted()).toEqual(["คุณสมชาย", "คุณสมใจ"]);
    const one = r.bookings.find((x) => x.contactName === "คุณสมใจ");
    expect(one).toMatchObject({
      resourceName: "ช่างเอ",
      serviceName: "ตัดผมชาย",
      status: "CONFIRMED",
    });
    expect(r.hours).toEqual({ opensAt: "10:00", closesAt: "20:00" });
    expect(r.tenant.resourceLabel).toBe("ช่าง");
  });

  it("แสดงนัดทุกสถานะ (รวมยกเลิก/ไม่มาตามนัด) เพื่อให้ร้านเห็นประวัติของวันนั้น", async () => {
    const x = await book(a, MON, "11:00", 0);
    const y = await book(a, MON, "14:00", 0);
    await forceStatus(prisma, x.id, "CANCELLED");
    await forceStatus(prisma, y.id, "NO_SHOW");
    const r = await getCalendar(deps, ctxOf(a), { date: MON, view: "day" });
    if (!r.ok) throw new Error(r.code);
    expect(r.bookings.map((z) => z.status).toSorted()).toEqual(["CANCELLED", "NO_SHOW"]);
  });

  it("นัดที่ข้ามเที่ยงคืนของร้านที่ปิดดึก นับเป็นของวันที่เปิด ไม่ใช่ของวันถัดไป", async () => {
    // ร้านเปิด 16:00–01:00 วันจันทร์ นัด 00:00 วันอังคารยังเป็นของ "วันจันทร์"
    await prisma.workingHours.deleteMany({ where: { tenantId: a.tenantId } });
    await prisma.workingHours.createMany({
      data: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
        tenantId: a.tenantId,
        weekday,
        opensAt: "16:00",
        closesAt: "01:00",
      })),
    });
    deps.clock.set(at(MON, "09:00"));
    await book(a, TUE, "00:00");
    const mon = await getCalendar(deps, ctxOf(a), { date: MON, view: "day" });
    const tue = await getCalendar(deps, ctxOf(a), { date: TUE, view: "day" });
    if (!mon.ok || !tue.ok) throw new Error("โหลดปฏิทินไม่สำเร็จ");
    expect(mon.bookings).toHaveLength(1);
    expect(tue.bookings).toHaveLength(0);
  });

  it("รายสัปดาห์: ทีละ resource ครอบจันทร์–อาทิตย์ของสัปดาห์ที่มีวันที่ขอ และไม่เอานัดของ resource อื่น", async () => {
    await book(a, MON, "11:00", 0, "คุณเอ1");
    await book(a, TUE, "11:00", 0, "คุณเอ2");
    await book(a, "2027-01-17", "11:00", 0, "คุณเอ-อาทิตย์");
    await book(a, "2027-01-18", "11:00", 0, "คุณเอ-สัปดาห์หน้า");
    await book(a, MON, "13:00", 1, "คุณบี");

    const r = await getCalendar(deps, ctxOf(a), {
      date: "2027-01-13",
      view: "week",
      resourceId: a.resourceIds[0],
    });
    if (!r.ok) throw new Error(r.code);
    expect(r.days[0]).toBe(MON);
    expect(r.days[6]).toBe("2027-01-17");
    expect(r.selectedResourceId).toBe(a.resourceIds[0]);
    expect(r.bookings.map((z) => z.contactName).toSorted()).toEqual([
      "คุณเอ-อาทิตย์",
      "คุณเอ1",
      "คุณเอ2",
    ]);
  });

  it("รายสัปดาห์ไม่ระบุ resource ใช้ resource แรกของร้าน", async () => {
    const r = await getCalendar(deps, ctxOf(a), { date: MON, view: "week" });
    if (!r.ok) throw new Error(r.code);
    expect(r.selectedResourceId).toBe(a.resourceIds[0]);
  });

  it("ขอ resource ของร้านอื่นในสัปดาห์: ไม่ยอมใช้ ตกกลับไปที่ resource แรกของร้านตัวเอง", async () => {
    await book(b, MON, "11:00", 0, "คุณร้านบี");
    const r = await getCalendar(deps, ctxOf(a), {
      date: MON,
      view: "week",
      resourceId: b.resourceIds[0],
    });
    if (!r.ok) throw new Error(r.code);
    expect(r.selectedResourceId).toBe(a.resourceIds[0]);
    expect(r.bookings).toEqual([]);
  });

  it("วันที่ที่ไม่ถูกต้องใช้วันนี้ตามนาฬิกา", async () => {
    const r = await getCalendar(deps, ctxOf(a), { date: "ไม่ใช่วันที่", view: "day" });
    if (!r.ok) throw new Error(r.code);
    expect(r.date).toBe("2027-01-10");
    expect(r.today).toBe("2027-01-10");
  });
});

describe("ฟอร์มสร้างนัดแทนลูกค้า", () => {
  it("ข้อมูลฟอร์มมีเฉพาะบริการและ resource ที่เปิดใช้ของร้านตัวเอง", async () => {
    await prisma.resource.update({ where: { id: a.resourceIds[1] }, data: { isActive: false } });
    const r = await getWalkInFormData(deps, ctxOf(a));
    if (!r.ok) throw new Error(r.code);
    expect(r.services.map((s) => s.id)).toEqual([a.serviceId]);
    expect(r.services[0]?.resourceIds).toEqual([a.resourceIds[0]]);
    expect(r.services[0]?.options.map((o) => o.label)).toEqual(["ผมยาว"]);
    expect(r.resources.map((x) => x.id)).toEqual([a.resourceIds[0]]);
  });

  it("เวลาว่างสำหรับ walk-in มีจุดที่ใกล้กว่า lead time ของลูกค้า และปฏิเสธบริการของร้านอื่น", async () => {
    deps.clock.set(at(MON, "12:30"));
    const r = await getWalkInAvailability(deps, ctxOf(a), { serviceId: a.serviceId });
    if (!r.ok) throw new Error(r.code);
    const today = r.days.find((d) => d.date === MON);
    expect(today?.slots.some((s) => s.start.toISOString() === at(MON, "13:00").toISOString())).toBe(
      true,
    );
    expect(await getWalkInAvailability(deps, ctxOf(a), { serviceId: b.serviceId })).toEqual({
      ok: false,
      code: "NOT_FOUND",
    });
  });
});

describe("กล่องข้อความจำลอง", () => {
  async function seedMessage(
    shop: SalonFixture,
    o: { text: string; channel?: "EMAIL" | "LINE"; hm?: string; createdAt?: Date },
  ) {
    const booking = await book(shop, MON, o.hm ?? "13:00", 0, "คุณกล่อง");
    const job = await prisma.notificationJob.findFirstOrThrow({ where: { bookingId: booking.id } });
    const channel = o.channel ?? "EMAIL";
    return prisma.mockMessage.create({
      data: {
        tenantId: shop.tenantId,
        bookingId: booking.id,
        jobId: job.id,
        channel,
        template: "BOOKED",
        to: channel === "EMAIL" ? "s***@example.com" : "U…abcd",
        subject: channel === "EMAIL" ? "จองสำเร็จ" : null,
        text: o.text,
        createdAt: o.createdAt ?? at(MON, "10:00"),
      },
    });
  }

  it("เห็นเฉพาะข้อความของร้านตัวเอง เรียงใหม่สุดก่อน และกรองตามช่องทางได้", async () => {
    const older = await seedMessage(a, {
      text: "ข้อความร้านเอ อีเมล",
      hm: "11:00",
      createdAt: at(MON, "10:00"),
    });
    await seedMessage(a, {
      text: "ข้อความร้านเอ ไลน์",
      channel: "LINE",
      hm: "15:00",
      createdAt: at(MON, "11:00"),
    });
    await seedMessage(b, { text: "ข้อความร้านบี ห้ามเห็น" });

    const all = await getInbox(deps, ctxOf(a), {});
    if (!all.ok) throw new Error(all.code);
    expect(all.messages.map((m) => m.text)).toEqual(["ข้อความร้านเอ ไลน์", "ข้อความร้านเอ อีเมล"]);
    expect(all.messages[1]?.id).toBe(older.id);
    expect(JSON.stringify(all)).not.toContain("ห้ามเห็น");

    const emailOnly = await getInbox(deps, ctxOf(a), { channel: "EMAIL" });
    if (!emailOnly.ok) throw new Error(emailOnly.code);
    expect(emailOnly.messages.map((m) => m.channel)).toEqual(["EMAIL"]);
  });

  it("แต่ละข้อความบอกนัดที่เกี่ยวข้อง (ชื่อผู้จอง บริการ) เพื่อกดไปดูนัดได้", async () => {
    await seedMessage(a, { text: "ทดสอบ" });
    const r = await getInbox(deps, ctxOf(a), {});
    if (!r.ok) throw new Error(r.code);
    expect(r.messages[0]).toMatchObject({ contactName: "คุณกล่อง", serviceName: "ตัดผมชาย" });
    expect(r.messages[0]?.bookingId).toBeTruthy();
  });
});

describe("งานแจ้งเตือนที่ FAILED", () => {
  async function failJob(shop: SalonFixture, name: string, hm: string, lastError: string) {
    const booking = await book(shop, MON, hm, 0, name);
    await prisma.booking.update({
      where: { id: booking.id },
      data: { contactEmail: "somchai@example.com" },
    });
    const job = await prisma.notificationJob.findFirstOrThrow({
      where: { bookingId: booking.id, channel: "EMAIL" },
    });
    await prisma.notificationJob.update({
      where: { id: job.id },
      data: { status: "FAILED", attempts: 5, lastError },
    });
    return { booking, job };
  }

  it("แสดงช่องทาง เทมเพลต นัด จำนวนครั้งที่ลอง lastError และผู้รับแบบซ่อนบางส่วน", async () => {
    const { booking, job } = await failJob(a, "คุณล้มเหลว", "13:00", "RESEND_HTTP_500");
    const r = await getFailedJobs(deps, ctxOf(a));
    if (!r.ok) throw new Error(r.code);
    expect(r.count).toBe(1);
    expect(r.jobs[0]).toMatchObject({
      id: job.id,
      bookingId: booking.id,
      channel: "EMAIL",
      template: "BOOKED",
      attempts: 5,
      lastError: "RESEND_HTTP_500",
      contactName: "คุณล้มเหลว",
      serviceName: "ตัดผมชาย",
      recipient: "s***@example.com",
    });
    expect(JSON.stringify(r.jobs[0])).not.toContain("somchai@example.com");
  });

  it("ผู้ใช้ร้าน A ไม่เห็นงาน FAILED ของร้าน B และตัวนับไม่รวมของ B", async () => {
    await failJob(a, "คุณเอ", "13:00", "ERR_A");
    await failJob(b, "คุณบี", "13:00", "ERR_B");
    await failJob(b, "คุณบีสอง", "15:00", "ERR_B2");
    const ra = await getFailedJobs(deps, ctxOf(a));
    const rb = await getFailedJobs(deps, ctxOf(b));
    if (!ra.ok || !rb.ok) throw new Error("โหลดไม่สำเร็จ");
    expect(ra.count).toBe(1);
    expect(ra.jobs.map((j) => j.lastError)).toEqual(["ERR_A"]);
    expect(rb.count).toBe(2);
    expect(JSON.stringify(ra)).not.toContain("ERR_B");
  });

  it("งานที่ส่งสำเร็จหรือยังรอส่งไม่ถูกนับ", async () => {
    await book(a, MON, "13:00");
    const r = await getFailedJobs(deps, ctxOf(a));
    if (!r.ok) throw new Error(r.code);
    expect(r.count).toBe(0);
    expect(r.jobs).toEqual([]);
  });

  it("ตัวนับกับรายการไม่เพี้ยนเมื่อมีงานมากกว่าที่แสดง (แสดงสูงสุด 100 รายการแต่นับครบ)", async () => {
    const booking = await book(a, MON, "13:00");
    await prisma.notificationJob.createMany({
      data: Array.from({ length: 105 }, (_, i) => ({
        tenantId: a.tenantId,
        bookingId: booking.id,
        channel: "EMAIL" as const,
        template: "BOOKED",
        sendAt: at(MON, "10:00"),
        status: "FAILED" as const,
        attempts: 5,
        lastError: `ERR_${i}`,
        idempotencyKey: `bulk-${i}`,
      })),
    });
    const r = await getFailedJobs(deps, ctxOf(a));
    if (!r.ok) throw new Error(r.code);
    expect(r.count).toBe(105);
    expect(r.jobs).toHaveLength(100);
  });
});

describe("ภาพรวม (แดชบอร์ด)", () => {
  it("นับนัดวันนี้ นัดรอยืนยันที่ยังมาไม่ถึง และงานล้มเหลวเฉพาะของร้านตัวเอง", async () => {
    const today = await book(a, "2027-01-10", "15:00", 0, "คุณวันนี้");
    const pending = await book(a, MON, "13:00", 0, "คุณรอยืนยัน");
    await forceStatus(prisma, pending.id, "PENDING");
    const past = await book(a, MON, "15:00", 0, "คุณรอยืนยันแต่เลยเวลา");
    await forceStatus(prisma, past.id, "PENDING");
    await prisma.notificationJob.updateMany({
      where: { bookingId: today.id },
      data: { status: "FAILED", attempts: 5, lastError: "X" },
    });
    const other = await book(b, "2027-01-10", "15:00", 0, "คุณร้านบี");
    await forceStatus(prisma, other.id, "PENDING");

    deps.clock.set(at(MON, "14:00"));
    const r = await getDashboard(deps, ctxOf(a));
    if (!r.ok) throw new Error(r.code);
    expect(r.today).toBe(MON);
    expect(r.todayBookings.map((x) => x.contactName)).toEqual(["คุณรอยืนยัน", "คุณรอยืนยันแต่เลยเวลา"]);
    expect(r.pendingCount).toBe(1); // นับเฉพาะที่ยังไม่ถึงเวลานัด และไม่นับร้านบี
    expect(r.failedJobs).toBe(2); // งานของนัดวันนี้ (BOOKED อีเมล + เตือน) ถูกตั้ง FAILED ทั้งหมด
  });
});
