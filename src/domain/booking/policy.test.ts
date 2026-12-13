import { describe, expect, it } from "vitest";
import { canCancel, canReschedule, type BookingPolicy, type PolicyBooking } from "./policy";

const policy: BookingPolicy = {
  slotIntervalMin: 15,
  minLeadMin: 120,
  maxAdvanceDays: 30,
  cancelCutoffMin: 180,
  rescheduleCutoffMin: 120,
  maxReschedules: 2,
  autoConfirm: true,
  allowAnyResource: true,
};

// นัดเริ่ม 15:00 เวลาไทย
const booking = (over: Partial<PolicyBooking> = {}): PolicyBooking => ({
  status: "CONFIRMED",
  startsAt: new Date("2026-12-10T08:00:00Z"),
  rescheduleCount: 0,
  ...over,
});
const bkk = (hm: string) => new Date(`2026-12-10T${hm}:00+07:00`);

describe("canCancel", () => {
  it("ลูกค้ายกเลิกได้ถ้ายังไม่ถึง cutoff (ก่อนนัด 3 ชม.)", () => {
    expect(canCancel(booking(), policy, bkk("11:00"))).toEqual({ ok: true });
  });

  it("ยกเลิกตรงขอบ cutoff พอดี (12:00 สำหรับนัด 15:00) ได้", () => {
    expect(canCancel(booking(), policy, bkk("12:00"))).toEqual({ ok: true });
  });

  it("เลย cutoff ไป 1 นาที ลูกค้ายกเลิกเองไม่ได้", () => {
    expect(canCancel(booking(), policy, bkk("12:01"))).toEqual({
      ok: false,
      reason: "CUTOFF_PASSED",
    });
  });

  it("staff ข้ามกฎ cutoff ได้", () => {
    expect(canCancel(booking(), policy, bkk("14:30"), { actor: "STAFF" })).toEqual({ ok: true });
  });

  it("นัด PENDING ยกเลิกได้", () => {
    expect(canCancel(booking({ status: "PENDING" }), policy, bkk("09:00"))).toEqual({ ok: true });
  });

  it.each(["CANCELLED", "COMPLETED", "NO_SHOW"] as const)(
    "นัดสถานะ %s ยกเลิกไม่ได้ แม้เป็น staff",
    (status) => {
      expect(canCancel(booking({ status }), policy, bkk("09:00"), { actor: "STAFF" })).toEqual({
        ok: false,
        reason: "INVALID_STATUS",
      });
    },
  );
});

describe("canReschedule", () => {
  it("ลูกค้าเลื่อนได้ถ้ายังไม่ถึง cutoff และยังไม่ครบจำนวนครั้ง", () => {
    expect(canReschedule(booking({ rescheduleCount: 1 }), policy, bkk("12:00"))).toEqual({
      ok: true,
    });
  });

  it("ใช้ rescheduleCutoffMin แยกจาก cancelCutoffMin (ขอบพอดี 13:00 ได้)", () => {
    expect(canReschedule(booking(), policy, bkk("13:00"))).toEqual({ ok: true });
    expect(canReschedule(booking(), policy, bkk("13:01"))).toEqual({
      ok: false,
      reason: "CUTOFF_PASSED",
    });
  });

  it("เลื่อนครบ maxReschedules แล้ว เลื่อนอีกไม่ได้", () => {
    expect(canReschedule(booking({ rescheduleCount: 2 }), policy, bkk("09:00"))).toEqual({
      ok: false,
      reason: "LIMIT_REACHED",
    });
  });

  it("staff ข้าม cutoff ได้ แต่ไม่ข้ามจำนวนครั้ง", () => {
    expect(canReschedule(booking(), policy, bkk("14:30"), { actor: "STAFF" })).toEqual({
      ok: true,
    });
    expect(
      canReschedule(booking({ rescheduleCount: 2 }), policy, bkk("09:00"), { actor: "STAFF" }),
    ).toEqual({ ok: false, reason: "LIMIT_REACHED" });
  });

  it("สถานะผิดตรวจก่อนเรื่องอื่น", () => {
    expect(
      canReschedule(booking({ status: "CANCELLED", rescheduleCount: 5 }), policy, bkk("14:30")),
    ).toEqual({ ok: false, reason: "INVALID_STATUS" });
  });

  it("ครบจำนวนครั้งตรวจก่อน cutoff", () => {
    expect(canReschedule(booking({ rescheduleCount: 2 }), policy, bkk("14:30"))).toEqual({
      ok: false,
      reason: "LIMIT_REACHED",
    });
  });
});
