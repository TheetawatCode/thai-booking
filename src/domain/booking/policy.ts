import { isActive, type BookingStatus } from "./status";

/** bookingPolicy ของร้าน (Spec §5) — Zod schema จะมาใน milestone ที่อ่านค่านี้จากฐานข้อมูล */
export interface BookingPolicy {
  slotIntervalMin: number;
  minLeadMin: number;
  maxAdvanceDays: number;
  cancelCutoffMin: number;
  rescheduleCutoffMin: number;
  maxReschedules: number;
  autoConfirm: boolean;
  allowAnyResource: boolean;
  /** buffer หลังนัดสุดท้ายเลยเวลาปิดได้หรือไม่ (ค่าเริ่มต้น true) */
  bufferMayExceedClose?: boolean;
}

export interface PolicyBooking {
  status: BookingStatus;
  startsAt: Date;
  rescheduleCount: number;
}

export type PolicyReason = "CUTOFF_PASSED" | "LIMIT_REACHED" | "INVALID_STATUS";
export type PolicyResult = { ok: true } | { ok: false; reason: PolicyReason };

/** STAFF ข้ามกฎ cutoff ได้ (ระบบบันทึกเป็น BookingEvent ในชั้น service) */
export interface PolicyOptions {
  actor?: "CUSTOMER" | "STAFF";
}

const MIN = 60_000;

/** ยังไม่เลย cutoff: now <= startsAt − cutoffMin (ขอบพอดียังทำได้) */
function beforeCutoff(booking: PolicyBooking, cutoffMin: number, now: Date): boolean {
  return now.getTime() <= booking.startsAt.getTime() - cutoffMin * MIN;
}

export function canCancel(
  booking: PolicyBooking,
  policy: Pick<BookingPolicy, "cancelCutoffMin">,
  now: Date,
  options: PolicyOptions = {},
): PolicyResult {
  if (!isActive(booking.status)) return { ok: false, reason: "INVALID_STATUS" };
  if (options.actor !== "STAFF" && !beforeCutoff(booking, policy.cancelCutoffMin, now)) {
    return { ok: false, reason: "CUTOFF_PASSED" };
  }
  return { ok: true };
}

export function canReschedule(
  booking: PolicyBooking,
  policy: Pick<BookingPolicy, "rescheduleCutoffMin" | "maxReschedules">,
  now: Date,
  options: PolicyOptions = {},
): PolicyResult {
  if (!isActive(booking.status)) return { ok: false, reason: "INVALID_STATUS" };
  if (booking.rescheduleCount >= policy.maxReschedules) {
    return { ok: false, reason: "LIMIT_REACHED" };
  }
  if (options.actor !== "STAFF" && !beforeCutoff(booking, policy.rescheduleCutoffMin, now)) {
    return { ok: false, reason: "CUTOFF_PASSED" };
  }
  return { ok: true };
}

/** ระยะจองล่วงหน้าสูงสุดที่ staff สร้าง/เลื่อนนัดได้ (วัน) */
export const STAFF_MAX_ADVANCE_DAYS = 365;

/**
 * policy สำหรับคำนวณช่วงว่างตอน staff สร้างหรือเลื่อนนัด: ไม่ติด lead time (walk-in จองเดี๋ยวนั้นได้)
 * และจองล่วงหน้าได้ไกลกว่าลูกค้า แต่ยังติดเวลาทำการ วันหยุด และนัดที่มีอยู่เหมือนเดิม
 */
export function staffSlotPolicy<P extends Pick<BookingPolicy, "minLeadMin" | "maxAdvanceDays">>(
  policy: P,
): P {
  return {
    ...policy,
    minLeadMin: 0,
    maxAdvanceDays: Math.max(policy.maxAdvanceDays, STAFF_MAX_ADVANCE_DAYS),
  };
}
