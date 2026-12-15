import { describe, expect, it } from "vitest";

import { instantAt } from "../time";
import {
  DISPATCH_BATCH_LIMIT,
  LEASE_MIN,
  MAX_ATTEMPTS,
  SEND_TIMEOUT_MS,
  canReclaimExpiredLease,
  leaseUntil,
  decideDispatch,
  isReminder,
  nextAfterFailure,
  type DispatchCheck,
} from "./dispatch-rules";

const STARTS = instantAt("2027-01-14", "13:00");

function decide(overrides: Partial<DispatchCheck> = {}) {
  return decideDispatch({
    template: "REMINDER_24H",
    bookingStatus: "CONFIRMED",
    startsAt: STARTS,
    now: instantAt("2027-01-13", "13:00"),
    hasRecipient: true,
    ...overrides,
  });
}

describe("isReminder", () => {
  it("เฉพาะ REMINDER_24H และ REMINDER_2H เป็นงานเตือน", () => {
    expect(isReminder("REMINDER_24H")).toBe(true);
    expect(isReminder("REMINDER_2H")).toBe(true);
    expect(isReminder("BOOKED")).toBe(false);
    expect(isReminder("CANCELLED")).toBe(false);
  });
});

describe("decideDispatch", () => {
  it("งานเตือนตรงเวลาของนัดที่ยืนยันแล้วส่งได้", () => {
    expect(decide()).toEqual({ action: "SEND" });
  });

  it("งานเตือนที่หยิบช้ากว่ากำหนดเกิน 60 นาที แต่นัดยังไม่เริ่ม ยังส่งได้", () => {
    expect(decide({ now: instantAt("2027-01-14", "12:59") })).toEqual({ action: "SEND" });
  });

  it("งานเตือนที่นัดเริ่มไปแล้ว (ขอบพอดีเวลาเริ่ม) ถูกยกเลิก", () => {
    expect(decide({ now: STARTS })).toEqual({ action: "CANCEL", reason: "BOOKING_STARTED" });
  });

  it.each(["PENDING", "CANCELLED", "COMPLETED", "NO_SHOW"] as const)(
    "งานเตือนของนัดสถานะ %s ถูกยกเลิก",
    (bookingStatus) => {
      expect(decide({ bookingStatus })).toEqual({ action: "CANCEL", reason: "BOOKING_INACTIVE" });
    },
  );

  it("ข้อความแจ้งยกเลิกส่งได้แม้นัดจะเป็น CANCELLED และเลยเวลาเริ่มแล้ว", () => {
    expect(
      decide({
        template: "CANCELLED",
        bookingStatus: "CANCELLED",
        now: instantAt("2027-01-15", "09:00"),
      }),
    ).toEqual({ action: "SEND" });
  });

  it("ไม่มีผู้รับ (ยังไม่ผูก LINE หรือไม่มีอีเมล) ถูกยกเลิกด้วยเหตุผล NO_RECIPIENT", () => {
    expect(decide({ hasRecipient: false })).toEqual({ action: "CANCEL", reason: "NO_RECIPIENT" });
    expect(decide({ template: "BOOKED", hasRecipient: false })).toEqual({
      action: "CANCEL",
      reason: "NO_RECIPIENT",
    });
  });
});

describe("nextAfterFailure: retry แบบ backoff สูงสุด 3 ครั้ง", () => {
  const now = instantAt("2027-01-13", "13:00");

  it("ส่งครั้งแรกไม่สำเร็จ ลองใหม่อีก 5 นาที", () => {
    expect(nextAfterFailure({ attempts: 1, retryable: true, now })).toEqual({
      status: "PENDING",
      sendAt: instantAt("2027-01-13", "13:05"),
    });
  });

  it("ระยะรอเพิ่มเป็น 15 และ 45 นาที", () => {
    expect(nextAfterFailure({ attempts: 2, retryable: true, now })).toMatchObject({
      sendAt: instantAt("2027-01-13", "13:15"),
    });
    expect(nextAfterFailure({ attempts: 3, retryable: true, now })).toMatchObject({
      sendAt: instantAt("2027-01-13", "13:45"),
    });
  });

  it("ครบ 4 ครั้ง (ครั้งแรก + retry 3 ครั้ง) แล้วเป็น FAILED", () => {
    expect(MAX_ATTEMPTS).toBe(4);
    expect(nextAfterFailure({ attempts: 4, retryable: true, now })).toEqual({ status: "FAILED" });
  });

  it("error ที่ลองใหม่ไม่มีประโยชน์ (เช่น 400) เป็น FAILED ทันที", () => {
    expect(nextAfterFailure({ attempts: 1, retryable: false, now })).toEqual({ status: "FAILED" });
  });
});

describe("lease ของงานที่กำลังส่ง", () => {
  it("lease ยาว 5 นาทีนับจากตอนหยิบ", () => {
    expect(LEASE_MIN).toBe(5);
    expect(leaseUntil(instantAt("2027-01-13", "13:00"))).toEqual(instantAt("2027-01-13", "13:05"));
  });

  it("งานที่ lease หมดแล้วหยิบส่งใหม่ได้ ถ้ายังลองไม่ครบ 4 ครั้ง", () => {
    expect(canReclaimExpiredLease(1)).toBe(true);
    expect(canReclaimExpiredLease(3)).toBe(true);
    expect(canReclaimExpiredLease(4)).toBe(false);
  });

  it("งานทั้งรอบส่งทันในกรณีแย่สุด ก่อน lease หมดและก่อน function ของ Vercel Hobby ถูกตัด (300 วินาที)", () => {
    const worstCaseMs = DISPATCH_BATCH_LIMIT * SEND_TIMEOUT_MS;
    expect(worstCaseMs).toBeLessThanOrEqual(240_000);
    expect(worstCaseMs).toBeLessThan(LEASE_MIN * 60_000);
  });
});
