import { describe, expect, it } from "vitest";

import { instantAt } from "../time";
import { idempotencyKey, planNotifications, type PlanInput } from "./plan";

const BOOKING_ID = "11111111-1111-4111-8111-111111111111";
/** นัด พฤ. 14 ม.ค. 2570 13:00 เวลาไทย (06:00 UTC) */
const STARTS = instantAt("2027-01-14", "13:00");
/** ตอนจอง: จ. 11 ม.ค. 2570 10:00 เวลาไทย */
const NOW = instantAt("2027-01-11", "10:00");

function plan(overrides: Partial<PlanInput> = {}) {
  return planNotifications({
    event: "CREATED",
    bookingId: BOOKING_ID,
    startsAt: STARTS,
    status: "CONFIRMED",
    hasEmail: true,
    lineLinked: false,
    now: NOW,
    ...overrides,
  });
}

const summary = (jobs: ReturnType<typeof plan>["jobs"]) =>
  jobs.map((j) => `${j.template}:${j.channel}@${j.sendAt.toISOString()}`);

describe("idempotencyKey", () => {
  it("รูปแบบเป็น {bookingId}:{template}:{channel}:{startsAt ISO} ตาม Spec §9.2", () => {
    expect(idempotencyKey(BOOKING_ID, "REMINDER_24H", "EMAIL", STARTS)).toBe(
      `${BOOKING_ID}:REMINDER_24H:EMAIL:2027-01-14T06:00:00.000Z`,
    );
  });
});

describe("planNotifications: จองสำเร็จ (CONFIRMED)", () => {
  it("ได้อีเมลยืนยันทันที เตือน 24 ชม. ทั้งอีเมลและ LINE และเตือน 2 ชม. ทาง LINE", () => {
    const result = plan();
    expect(result.cancel).toBe("NONE");
    expect(summary(result.jobs)).toEqual([
      "BOOKED:EMAIL@2027-01-11T03:00:00.000Z",
      "REMINDER_24H:EMAIL@2027-01-13T06:00:00.000Z",
      "REMINDER_24H:LINE@2027-01-13T06:00:00.000Z",
      "REMINDER_2H:LINE@2027-01-14T04:00:00.000Z",
    ]);
  });

  it("sendAt ของการเตือนตรงกับเวลาไทย: 24 ชม. ก่อนคือ พ. 13 ม.ค. 13:00 และ 2 ชม. ก่อนคือ 11:00", () => {
    const [, email24, , line2] = plan().jobs;
    expect(email24?.sendAt).toEqual(instantAt("2027-01-13", "13:00"));
    expect(line2?.sendAt).toEqual(instantAt("2027-01-14", "11:00"));
  });

  it("ข้อความยืนยันทาง LINE ส่งเฉพาะเมื่อผูก LINE แล้ว", () => {
    expect(summary(plan({ lineLinked: true }).jobs)).toContain(
      "BOOKED:LINE@2027-01-11T03:00:00.000Z",
    );
  });

  it("ไม่กรอกอีเมลก็ไม่มีงานอีเมลเลย", () => {
    expect(plan({ hasEmail: false }).jobs.every((j) => j.channel === "LINE")).toBe(true);
  });

  it("ทุกงานมี idempotencyKey ที่ผูกกับเวลานัด", () => {
    for (const job of plan().jobs) {
      expect(job.idempotencyKey).toBe(
        idempotencyKey(BOOKING_ID, job.template, job.channel, STARTS),
      );
    }
  });

  it("จองล่วงหน้าไม่ถึง 24 ชม. ไม่สร้างการเตือน 24 ชม. ที่เลยเวลาไปแล้ว", () => {
    const now = instantAt("2027-01-14", "08:00");
    expect(summary(plan({ now }).jobs)).toEqual([
      "BOOKED:EMAIL@2027-01-14T01:00:00.000Z",
      "REMINDER_2H:LINE@2027-01-14T04:00:00.000Z",
    ]);
  });

  it("จองล่วงหน้าพอดี 2 ชม. ไม่สร้างการเตือน 2 ชม. เพราะถึงเวลาแล้ว (ขอบพอดี)", () => {
    const now = instantAt("2027-01-14", "11:00");
    expect(summary(plan({ now }).jobs)).toEqual(["BOOKED:EMAIL@2027-01-14T04:00:00.000Z"]);
  });

  it("นัดข้ามปี: นัด 1 ม.ค. 2570 00:30 เตือน 24 ชม. คือ 31 ธ.ค. 2569 00:30 เวลาไทย", () => {
    const startsAt = instantAt("2027-01-01", "00:30");
    const now = instantAt("2026-12-20", "10:00");
    const reminder = plan({ startsAt, now }).jobs.find((j) => j.template === "REMINDER_24H");
    expect(reminder?.sendAt).toEqual(instantAt("2026-12-31", "00:30"));
    expect(reminder?.sendAt.toISOString()).toBe("2026-12-30T17:30:00.000Z");
  });
});

describe("planNotifications: ได้รับคำขอ (PENDING)", () => {
  it("ส่งข้อความรับคำขอ แต่ยังไม่ตั้งการเตือนจนกว่าร้านจะยืนยัน", () => {
    expect(summary(plan({ status: "PENDING" }).jobs)).toEqual([
      "REQUESTED:EMAIL@2027-01-11T03:00:00.000Z",
    ]);
  });
});

describe("planNotifications: ร้านยืนยันนัด", () => {
  it("ส่งข้อความยืนยันและตั้งการเตือนครบ", () => {
    const result = plan({ event: "CONFIRMED", lineLinked: true });
    expect(result.cancel).toBe("NONE");
    expect(result.jobs.map((j) => `${j.template}:${j.channel}`)).toEqual([
      "CONFIRMED:EMAIL",
      "CONFIRMED:LINE",
      "REMINDER_24H:EMAIL",
      "REMINDER_24H:LINE",
      "REMINDER_2H:LINE",
    ]);
  });
});

describe("planNotifications: เลื่อนนัด", () => {
  const newStarts = instantAt("2027-01-15", "16:00");

  it("ยกเลิกการเตือนเดิม แล้วสร้างข้อความเลื่อนนัดกับการเตือนตามเวลาใหม่", () => {
    const result = plan({ event: "RESCHEDULED", startsAt: newStarts });
    expect(result.cancel).toBe("REMINDERS");
    expect(summary(result.jobs)).toEqual([
      "RESCHEDULED:EMAIL@2027-01-11T03:00:00.000Z",
      "REMINDER_24H:EMAIL@2027-01-14T09:00:00.000Z",
      "REMINDER_24H:LINE@2027-01-14T09:00:00.000Z",
      "REMINDER_2H:LINE@2027-01-15T07:00:00.000Z",
    ]);
    expect(result.jobs[1]?.idempotencyKey).toContain("2027-01-15T09:00:00.000Z");
  });

  it("นัดที่ยังรอยืนยัน เลื่อนแล้วยังไม่มีการเตือน", () => {
    const result = plan({ event: "RESCHEDULED", status: "PENDING", startsAt: newStarts });
    expect(result.jobs.map((j) => j.template)).toEqual(["RESCHEDULED"]);
  });
});

describe("planNotifications: ยกเลิกและจบนัด", () => {
  it("ยกเลิกนัดแล้วยกเลิกงานที่ค้างทั้งหมด และส่งข้อความแจ้งยกเลิก", () => {
    const result = plan({ event: "CANCELLED", status: "CANCELLED", lineLinked: true });
    expect(result.cancel).toBe("ALL");
    expect(result.jobs.map((j) => `${j.template}:${j.channel}`)).toEqual([
      "CANCELLED:EMAIL",
      "CANCELLED:LINE",
    ]);
  });

  it.each(["COMPLETED", "NO_SHOW"] as const)("%s ยกเลิกการเตือนที่ค้างและไม่ส่งข้อความ", (event) => {
    const result = plan({ event, status: event });
    expect(result).toEqual({ cancel: "REMINDERS", jobs: [] });
  });
});
