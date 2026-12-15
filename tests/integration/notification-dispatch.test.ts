/**
 * dispatcher (Spec §9.2): หยิบงานด้วย FOR UPDATE SKIP LOCKED แต่ละงานต้องถูกส่งครั้งเดียว
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { createPrismaClient } from "@/server/db";
import { cancelBooking, createBooking, type BookingDeps } from "@/server/booking";
import { DISPATCH_BATCH_LIMIT } from "@/domain/notification";
import {
  createMockSender,
  dispatchDueJobs,
  listMockMessages,
  type DispatchDeps,
} from "@/server/notification";

import {
  MON,
  at,
  createSalon,
  customer,
  fakeClock,
  resetDatabase,
  type SalonFixture,
} from "./helpers/fixtures";
import { BASE_URL, jobsOf, recordingSenders } from "./helpers/notification";

const prisma = createPrismaClient();
let salon: SalonFixture;
let clock: ReturnType<typeof fakeClock>;
let bookingDeps: BookingDeps;

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetDatabase(prisma);
  salon = await createSalon(prisma);
  clock = fakeClock(); // อา. 10 ม.ค. 2570 10:00 เวลาไทย
  bookingDeps = { prisma, clock };
});

function deps(senders: DispatchDeps["senders"]): DispatchDeps {
  return { prisma, clock, senders, baseUrl: BASE_URL };
}

let slotSeq = 0;
/** จองนัดไม่ซ้ำเวลา (ช่าง 2 คน × ช่วงละ 90 นาที เริ่ม จ. 11 ม.ค.) */
async function book(
  who: { name: string; phone: string; email?: string } = customer(),
  opts: { day?: string; hm?: string; resource?: 0 | 1 } = {},
) {
  slotSeq++;
  const result = await createBooking(bookingDeps, {
    tenantSlug: salon.slug,
    serviceId: salon.serviceId,
    resourceId: salon.resourceIds[opts.resource ?? 0],
    startsAt: at(opts.day ?? MON, opts.hm ?? "13:00").toISOString(),
    customer: who,
  });
  if (!result.ok) throw new Error(`${result.code} (#${slotSeq})`);
  return result;
}

/** สร้างงาน PENDING ที่ถึงเวลาแล้ว n งาน ผ่านการจองจริง (นัดละ 1 งานอีเมลทันที) */
async function bookMany(n: number) {
  const days = ["2027-01-11", "2027-01-12", "2027-01-13", "2027-01-14", "2027-01-15"];
  const hours = ["10:00", "11:30", "13:00", "14:30", "16:00", "17:30"];
  const ids: string[] = [];
  outer: for (const day of days) {
    for (const hm of hours) {
      for (const resource of [0, 1] as const) {
        if (ids.length >= n) break outer;
        ids.push((await book(customer(), { day, hm, resource })).booking.id);
      }
    }
  }
  return ids;
}

describe("dispatchDueJobs: ส่งเฉพาะงานที่ถึงเวลา", () => {
  it("ส่งอีเมลยืนยันทันที ส่วนงานเตือนที่ยังไม่ถึงเวลายัง PENDING", async () => {
    const { booking } = await book();
    const senders = recordingSenders();
    const result = await dispatchDueJobs(deps(senders));

    expect(result).toMatchObject({ claimed: 1, sent: 1, retried: 0, failed: 0, cancelled: 0 });
    expect(senders.all().map((m) => m.template)).toEqual(["BOOKED"]);
    const jobs = await jobsOf(prisma, booking.id);
    expect(jobs.find((j) => j.template === "BOOKED")).toMatchObject({
      status: "SENT",
      attempts: 1,
      sentAt: clock.now(),
    });
    expect(jobs.filter((j) => j.template !== "BOOKED").every((j) => j.status === "PENDING")).toBe(
      true,
    );
  });

  it("ถึงเวลาเตือน 24 ชม. (อา. 13:00) แล้วส่งอีเมลเตือน", async () => {
    await book();
    const senders = recordingSenders();
    await dispatchDueJobs(deps(senders));
    clock.set(at("2027-01-10", "13:00"));
    await dispatchDueJobs(deps(senders));
    expect(senders.EMAIL.sent.map((m) => m.template)).toEqual(["BOOKED", "REMINDER_24H"]);
  });

  it(`หยิบครั้งละไม่เกิน ${DISPATCH_BATCH_LIMIT} งาน`, async () => {
    await bookMany(DISPATCH_BATCH_LIMIT + 5);
    const senders = recordingSenders();
    expect(await dispatchDueJobs(deps(senders))).toMatchObject({
      claimed: DISPATCH_BATCH_LIMIT,
      sent: DISPATCH_BATCH_LIMIT,
    });
    expect(await dispatchDueJobs(deps(senders))).toMatchObject({ claimed: 5, sent: 5 });
  });
});

describe("แต่ละงานถูกส่งครั้งเดียว", () => {
  it("เรียก dispatch ซ้ำ ครั้งที่สองไม่ส่งอะไรเลย", async () => {
    await bookMany(5);
    const senders = recordingSenders();
    await dispatchDueJobs(deps(senders));
    const second = await dispatchDueJobs(deps(senders));
    expect(second).toMatchObject({ claimed: 0, sent: 0 });
    const ids = senders.all().map((m) => m.jobId);
    expect(ids).toHaveLength(5);
    expect(new Set(ids).size).toBe(5);
  });

  it("เรียก dispatch พร้อมกัน 2 ตัว แต่ละงานถูกส่งครั้งเดียว (10 รอบ)", async () => {
    const total = DISPATCH_BATCH_LIMIT * 2;
    const ids = await bookMany(total);
    const jobIds = (
      await prisma.notificationJob.findMany({
        where: { bookingId: { in: ids }, template: "BOOKED" },
        select: { id: true },
      })
    ).map((j) => j.id);
    expect(jobIds).toHaveLength(total);

    for (let round = 1; round <= 10; round++) {
      await prisma.notificationJob.updateMany({
        where: { id: { in: jobIds } },
        data: { status: "PENDING", attempts: 0, sentAt: null, lockedUntil: null },
      });
      // ตัวส่งหน่วงเล็กน้อยให้สอง dispatcher ทำงานซ้อนกันจริง
      const senders = recordingSenders({ delayMs: 2 });
      const [a, b] = await Promise.all([
        dispatchDueJobs(deps(senders)),
        dispatchDueJobs(deps(senders)),
      ]);

      const sentIds = senders.all().map((m) => m.jobId);
      expect(sentIds, `รอบ ${round}`).toHaveLength(total);
      expect(new Set(sentIds).size, `รอบ ${round}`).toBe(total);
      expect(a.sent + b.sent, `รอบ ${round}`).toBe(total);
      const statuses = await prisma.notificationJob.groupBy({
        by: ["status"],
        where: { id: { in: jobIds } },
        _count: true,
      });
      expect(statuses, `รอบ ${round}`).toEqual([{ status: "SENT", _count: total }]);
    }
  });

  it("dispatcher ที่ใช้ mock sender จริงพร้อมกัน 2 ตัว ได้ข้อความในกล่องจำลองงานละ 1 ข้อความ", async () => {
    await bookMany(20);
    const mock = createMockSender(prisma);
    const senders = { EMAIL: mock, LINE: mock };
    await Promise.all([dispatchDueJobs(deps(senders)), dispatchDueJobs(deps(senders))]);
    const rows = await prisma.mockMessage.groupBy({ by: ["jobId"], _count: true });
    expect(rows).toHaveLength(20);
    expect(rows.every((r) => r._count === 1)).toBe(true);
  });
});

describe("retry แบบ backoff", () => {
  it("ล้มแบบลองใหม่ได้: กลับเป็น PENDING เลื่อนไป 5, 15, 45 นาที แล้ว FAILED เมื่อครบ 4 ครั้ง", async () => {
    const { booking } = await book();
    const senders = recordingSenders({
      result: () => ({ ok: false, retryable: true, error: "resend:HTTP_503" }),
    });
    const job = () =>
      prisma.notificationJob.findFirstOrThrow({
        where: { bookingId: booking.id, template: "BOOKED" },
      });

    const expectedWait = [5, 15, 45];
    for (let attempt = 1; attempt <= 3; attempt++) {
      expect(await dispatchDueJobs(deps(senders))).toMatchObject({ retried: 1 });
      const row = await job();
      expect(row).toMatchObject({
        status: "PENDING",
        attempts: attempt,
        lastError: "resend:HTTP_503",
      });
      expect(row.sendAt.getTime() - clock.now().getTime()).toBe(
        expectedWait[attempt - 1]! * 60_000,
      );
      // ยังไม่ถึงเวลา retry ก็ยังไม่ถูกหยิบ
      expect(await dispatchDueJobs(deps(senders))).toMatchObject({ claimed: 0 });
      clock.set(row.sendAt);
    }
    expect(await dispatchDueJobs(deps(senders))).toMatchObject({ failed: 1 });
    expect(await job()).toMatchObject({ status: "FAILED", attempts: 4 });
    expect(senders.EMAIL.sent).toHaveLength(4);
  });

  it("ล้มแบบลองใหม่ไม่ได้ (เช่น 400) เป็น FAILED ทันที", async () => {
    const { booking } = await book();
    const senders = recordingSenders({
      result: () => ({ ok: false, retryable: false, error: "resend:HTTP_422" }),
    });
    expect(await dispatchDueJobs(deps(senders))).toMatchObject({ failed: 1 });
    const row = await prisma.notificationJob.findFirstOrThrow({
      where: { bookingId: booking.id, template: "BOOKED" },
    });
    expect(row).toMatchObject({ status: "FAILED", attempts: 1, lastError: "resend:HTTP_422" });
  });

  it("sender โยน error ถือว่าลองใหม่ได้ และไม่ทำให้งานอื่นในรอบเดียวกันล้ม", async () => {
    await bookMany(3);
    let calls = 0;
    const senders = recordingSenders({
      result: () => {
        calls++;
        if (calls === 1) throw new Error("network down");
        return { ok: true };
      },
    });
    expect(await dispatchDueJobs(deps(senders))).toMatchObject({ sent: 2, retried: 1 });
  });
});

describe("งานเตือนที่หยิบช้า (Spec §9.2)", () => {
  it("ช้ากว่ากำหนดเกิน 60 นาทีแต่นัดยังไม่เริ่ม ยังส่ง", async () => {
    const { booking } = await book();
    clock.set(at(MON, "12:30")); // เตือน 2 ชม. กำหนด 11:00 มาช้า 90 นาที
    const senders = recordingSenders();
    await dispatchDueJobs(deps(senders));
    expect(senders.EMAIL.sent.map((m) => m.template).sort()).toEqual(["BOOKED", "REMINDER_24H"]);
    const twoHour = await prisma.notificationJob.findFirstOrThrow({
      where: { bookingId: booking.id, template: "REMINDER_2H" },
    });
    // LINE ยังไม่ผูก จึงยกเลิกด้วยเหตุผลไม่มีผู้รับ ไม่ใช่เพราะช้า
    expect(twoHour).toMatchObject({ status: "CANCELLED", lastError: "NO_RECIPIENT" });
  });

  it("นัดเริ่มไปแล้ว งานเตือนถูก CANCELLED ไม่ส่ง", async () => {
    const { booking } = await book();
    clock.set(at(MON, "13:00"));
    const senders = recordingSenders();
    await dispatchDueJobs(deps(senders));
    expect(senders.all().map((m) => m.template)).toEqual(["BOOKED"]);
    const reminders = (await jobsOf(prisma, booking.id)).filter((j) =>
      j.template.startsWith("REMINDER"),
    );
    expect(reminders.every((j) => j.status === "CANCELLED")).toBe(true);
    expect(reminders.filter((j) => j.channel === "EMAIL").map((j) => j.lastError)).toEqual([
      "BOOKING_STARTED",
    ]);
  });
});

describe("ผู้รับและเนื้อหามาจาก Booking.contact* เท่านั้น", () => {
  it("จองเบอร์เดิมด้วยชื่อและอีเมลใหม่ ข้อความไปที่อีเมลและชื่อของนัดนั้น ไม่ใช่ของ Customer", async () => {
    const phone = "0815559001";
    await book({ name: "เจ้าของเบอร์", phone, email: "owner@example.com" });
    const second = await book(
      { name: "ผู้จองคนที่สอง", phone, email: "second@example.com" },
      { hm: "16:00" },
    );
    const senders = recordingSenders();
    await dispatchDueJobs(deps(senders));

    const msg = senders.EMAIL.sent.find((m) => m.bookingId === second.booking.id);
    expect(msg?.to).toBe("second@example.com");
    expect(msg?.text).toContain("สวัสดีคุณผู้จองคนที่สอง");
    expect(msg?.text).not.toContain("เจ้าของเบอร์");
    const cust = await prisma.customer.findFirstOrThrow({ where: { phone } });
    expect(cust).toMatchObject({ name: "เจ้าของเบอร์", email: "owner@example.com" });
  });

  it("งาน LINE ส่งไปที่ contactLineUserId ของนัด เมื่อผูกแล้ว", async () => {
    const { booking } = await book();
    await prisma.booking.update({
      where: { id: booking.id },
      data: { contactLineUserId: "Udeadbeefdeadbeefdeadbeefdeadbeef" },
    });
    clock.set(at(MON, "11:00"));
    const senders = recordingSenders();
    await dispatchDueJobs(deps(senders));
    // เตือน 24 ชม. ที่ยังไม่ถูกหยิบ (กำหนด อา. 13:00) ก็ถึงเวลาแล้วเช่นกัน
    expect(senders.LINE.sent.map((m) => [m.template, m.to])).toEqual([
      ["REMINDER_24H", "Udeadbeefdeadbeefdeadbeefdeadbeef"],
      ["REMINDER_2H", "Udeadbeefdeadbeefdeadbeefdeadbeef"],
    ]);
  });

  it("ข้อความมีชื่อร้าน บริการ วันที่ พ.ศ. เวลา และลิงก์จัดการนัดที่ใช้ได้จริง", async () => {
    const created = await book();
    const senders = recordingSenders();
    await dispatchDueJobs(deps(senders));
    const [msg] = senders.EMAIL.sent;
    const link = `${BASE_URL}/${salon.slug}/manage/${created.manageToken}`;
    expect(msg?.text).toContain("ร้านทดสอบ test-salon");
    expect(msg?.text).toContain("ตัดผมชาย");
    expect(msg?.text).toContain("จ. 11 ม.ค. 2570");
    expect(msg?.text).toContain("13:00–14:00 น.");
    expect(msg?.text).toContain(link);
    expect(msg?.html).toContain(link);

    // token ในลิงก์ (สร้างใหม่ตอนส่ง) ใช้ยกเลิกนัดได้จริง
    const token = msg!.text.split("/manage/")[1]!.split(/\s/)[0]!;
    const cancelled = await cancelBooking(
      bookingDeps,
      { by: "token", tenantSlug: salon.slug, token },
      {},
    );
    expect(cancelled.ok).toBe(true);
  });
});

describe("กล่องข้อความจำลอง (mock)", () => {
  it("บันทึกข้อความที่ส่ง โดยซ่อนผู้รับและ token และอ่านได้เฉพาะของร้านตัวเอง", async () => {
    const created = await book({
      name: "สมหญิง",
      phone: "0815559002",
      email: "somying@example.com",
    });
    const other = await createSalon(prisma, "other-salon");
    const otherBooking = await createBooking(bookingDeps, {
      tenantSlug: other.slug,
      serviceId: other.serviceId,
      resourceId: other.resourceIds[0],
      startsAt: at(MON, "13:00").toISOString(),
      customer: customer(),
    });
    expect(otherBooking.ok).toBe(true);

    const mock = createMockSender(prisma);
    await dispatchDueJobs(deps({ EMAIL: mock, LINE: mock }));

    const inbox = await listMockMessages(prisma, salon.tenantId);
    expect(inbox).toHaveLength(1);
    const [m] = inbox;
    expect(m).toMatchObject({
      channel: "EMAIL",
      template: "BOOKED",
      to: "s***@example.com",
      bookingId: created.booking.id,
    });
    expect(m?.subject).toContain("ร้านทดสอบ test-salon");
    expect(m?.text).toContain("สวัสดีคุณสมหญิง");
    for (const body of [m?.text, m?.html, JSON.stringify(m)]) {
      expect(body).not.toContain(created.manageToken);
      expect(body).not.toContain("somying@example.com");
    }
    expect(m?.text).toContain(`/${salon.slug}/manage/[ซ่อนไว้]`);

    expect(await listMockMessages(prisma, other.tenantId)).toHaveLength(1);
  });
});

describe("lease: งานที่ค้าง SENDING", () => {
  /** ทำให้งานยืนยันการจองค้างเป็น SENDING เหมือน dispatcher ตัวก่อนตายกลางทาง */
  let stuckSeq = 0;
  async function stuckJob(lockedUntil: Date, attempts = 1) {
    // แต่ละงานใช้นัดคนละเวลา
    const hm = ["10:00", "11:30", "14:30", "16:00"][stuckSeq++ % 4];
    const { booking } = await book(customer(), { hm });
    const job = await prisma.notificationJob.findFirstOrThrow({
      where: { bookingId: booking.id, template: "BOOKED" },
    });
    await prisma.notificationJob.update({
      where: { id: job.id },
      data: { status: "SENDING", lockedUntil, attempts },
    });
    return job.id;
  }
  const minutes = (n: number) => new Date(clock.now().getTime() + n * 60_000);

  it("ตอนหยิบตั้ง status = SENDING และ lockedUntil = now + 5 นาที", async () => {
    const { booking } = await book();
    const seen: unknown[] = [];
    const senders = recordingSenders({
      result: () => ({ ok: true }),
    });
    const spy = {
      ...senders,
      EMAIL: {
        sent: senders.EMAIL.sent,
        async send(msg: Parameters<typeof senders.EMAIL.send>[0], ctx: { now: Date }) {
          seen.push(
            await prisma.notificationJob.findUniqueOrThrow({
              where: { id: msg.jobId },
              select: { status: true, lockedUntil: true, attempts: true },
            }),
          );
          return senders.EMAIL.send(msg, ctx);
        },
      },
    };
    await dispatchDueJobs(deps(spy));
    expect(seen).toEqual([{ status: "SENDING", lockedUntil: minutes(5), attempts: 1 }]);
    const done = await prisma.notificationJob.findFirstOrThrow({
      where: { bookingId: booking.id, template: "BOOKED" },
    });
    expect(done).toMatchObject({ status: "SENT", lockedUntil: null });
  });

  it("lease หมดแล้ว (lockedUntil < now) ถูกหยิบส่งใหม่ 1 ครั้ง และ attempts += 1", async () => {
    const id = await stuckJob(minutes(-1));
    const senders = recordingSenders();
    expect(await dispatchDueJobs(deps(senders))).toMatchObject({ claimed: 1, sent: 1 });
    expect(await dispatchDueJobs(deps(senders))).toMatchObject({ claimed: 0, sent: 0 });

    expect(senders.all().map((m) => m.jobId)).toEqual([id]);
    expect(await prisma.notificationJob.findUniqueOrThrow({ where: { id } })).toMatchObject({
      status: "SENT",
      attempts: 2,
      lockedUntil: null,
    });
  });

  it("lease ยังไม่หมด (รวมขอบพอดี lockedUntil = now) ไม่ถูกแตะเลย", async () => {
    const future = await stuckJob(minutes(3));
    const boundary = await stuckJob(clock.now());
    const before = await prisma.notificationJob.findMany({
      where: { id: { in: [future, boundary] } },
      orderBy: { id: "asc" },
    });

    const senders = recordingSenders();
    await dispatchDueJobs(deps(senders));
    expect(senders.all().map((m) => m.jobId)).not.toContain(future);
    expect(senders.all().map((m) => m.jobId)).not.toContain(boundary);
    const after = await prisma.notificationJob.findMany({
      where: { id: { in: [future, boundary] } },
      orderBy: { id: "asc" },
    });
    expect(after).toEqual(before);
  });

  it("lease หมดแต่ลองครบ 4 ครั้งแล้ว เป็น FAILED โดยไม่ส่งซ้ำ", async () => {
    const id = await stuckJob(minutes(-1), 4);
    const senders = recordingSenders();
    expect(await dispatchDueJobs(deps(senders))).toMatchObject({ claimed: 0, failed: 1 });
    expect(senders.all()).toHaveLength(0);
    expect(await prisma.notificationJob.findUniqueOrThrow({ where: { id } })).toMatchObject({
      status: "FAILED",
      attempts: 4,
      lastError: "LEASE_EXPIRED",
      lockedUntil: null,
    });
  });

  it("ส่งใหม่หลัง lease หมดแล้วล้มอีก ใช้ backoff และขีดจำกัดเดิม", async () => {
    const id = await stuckJob(minutes(-1), 3);
    const senders = recordingSenders({
      result: () => ({ ok: false, retryable: true, error: "resend:HTTP_503" }),
    });
    await dispatchDueJobs(deps(senders));
    expect(await prisma.notificationJob.findUniqueOrThrow({ where: { id } })).toMatchObject({
      status: "FAILED",
      attempts: 4,
    });
  });

  it("dispatcher ที่ lease หมดไปแล้วและมีตัวอื่นหยิบงานไปแทน บันทึกผลทับไม่ได้", async () => {
    const { booking } = await book();
    const senders = recordingSenders({ result: () => ({ ok: true }) });
    const slow = {
      ...senders,
      EMAIL: {
        sent: senders.EMAIL.sent,
        async send(msg: Parameters<typeof senders.EMAIL.send>[0], ctx: { now: Date }) {
          // ระหว่างที่ตัวนี้ส่งอยู่ lease หมดและ dispatcher ตัวอื่นหยิบงานนี้ไปแล้ว
          await prisma.notificationJob.update({
            where: { id: msg.jobId },
            data: { attempts: { increment: 1 }, lockedUntil: minutes(20) },
          });
          return senders.EMAIL.send(msg, ctx);
        },
      },
    };
    const result = await dispatchDueJobs(deps(slow));
    expect(result).toMatchObject({ claimed: 1, sent: 0 });
    expect(
      await prisma.notificationJob.findFirstOrThrow({
        where: { bookingId: booking.id, template: "BOOKED" },
      }),
    ).toMatchObject({ status: "SENDING", attempts: 2, lockedUntil: minutes(20) });
  });
});
