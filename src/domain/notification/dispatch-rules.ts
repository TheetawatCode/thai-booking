/** กติกาของ dispatcher (Spec §9.2) โค้ดล้วน */
import type { BookingStatus } from "../booking";
import type { NotificationTemplate } from "./plan";

export const REMINDER_TEMPLATES = [
  "REMINDER_24H",
  "REMINDER_2H",
] as const satisfies readonly NotificationTemplate[];

export function isReminder(template: NotificationTemplate): boolean {
  return (REMINDER_TEMPLATES as readonly NotificationTemplate[]).includes(template);
}

export interface DispatchCheck {
  template: NotificationTemplate;
  bookingStatus: BookingStatus;
  startsAt: Date;
  now: Date;
  /** มีที่อยู่ผู้รับของช่องทางนี้ (contactEmail / contactLineUserId) */
  hasRecipient: boolean;
}

export type CancelReason = "BOOKING_STARTED" | "BOOKING_INACTIVE" | "NO_RECIPIENT";

export type DispatchDecision = { action: "SEND" } | { action: "CANCEL"; reason: CancelReason };

/**
 * ตัดสินตอนหยิบงานว่าจะส่งหรือยกเลิก
 * - งานเตือน: นัดต้องยัง CONFIRMED และยังไม่เริ่ม (หยิบช้าเกิน 60 นาทีก็ยังส่ง ถ้านัดยังไม่เริ่ม)
 * - ทุกงาน: ต้องมีผู้รับ
 */
export function decideDispatch(c: DispatchCheck): DispatchDecision {
  if (isReminder(c.template)) {
    if (c.bookingStatus !== "CONFIRMED") return { action: "CANCEL", reason: "BOOKING_INACTIVE" };
    if (c.startsAt.getTime() <= c.now.getTime()) {
      return { action: "CANCEL", reason: "BOOKING_STARTED" };
    }
  }
  if (!c.hasRecipient) return { action: "CANCEL", reason: "NO_RECIPIENT" };
  return { action: "SEND" };
}

/** ส่งครั้งแรก + retry สูงสุด 3 ครั้ง */
export const MAX_ATTEMPTS = 4;
/** ระยะรอก่อน retry ครั้งที่ 1, 2, 3 (นาที) */
export const RETRY_BACKOFF_MIN = [5, 15, 45] as const;

export type FailureOutcome = { status: "PENDING"; sendAt: Date } | { status: "FAILED" };

/** `attempts` คือจำนวนครั้งที่ลองไปแล้วรวมครั้งนี้ */
export function nextAfterFailure(args: {
  attempts: number;
  retryable: boolean;
  now: Date;
}): FailureOutcome {
  if (!args.retryable || args.attempts >= MAX_ATTEMPTS) return { status: "FAILED" };
  // attempts อยู่ในช่วง 1..MAX_ATTEMPTS-1 ตรงกับ RETRY_BACKOFF_MIN ทีละตัว
  const waitMin = RETRY_BACKOFF_MIN[Math.max(0, args.attempts - 1)];
  return { status: "PENDING", sendAt: new Date(args.now.getTime() + waitMin * 60_000) };
}

/** lease ของงานที่ถูกหยิบไปส่ง (นาที) ต้องไม่น้อยกว่า maxDuration ของ function (Vercel Hobby 300 วินาที) */
export const LEASE_MIN = 5;

export function leaseUntil(now: Date): Date {
  return new Date(now.getTime() + LEASE_MIN * 60_000);
}

/** งานที่ lease หมดแล้วหยิบส่งใหม่ได้ ถ้ายังลองไม่ครบ MAX_ATTEMPTS (การหยิบใหม่นับเป็นอีกครั้ง) */
export function canReclaimExpiredLease(attempts: number): boolean {
  return attempts < MAX_ATTEMPTS;
}

/** timeout ของการเรียกผู้ให้บริการแต่ละครั้ง */
export const SEND_TIMEOUT_MS = 10_000;

/**
 * จำนวนงานต่อรอบ: กรณีแย่สุดทุกงานรอจน timeout = 20 × 10 วินาที = 200 วินาที
 * ยังเหลือเวลาก่อน function ของ Vercel Hobby ถูกตัดที่ 300 วินาที และก่อน lease 5 นาทีหมด
 */
export const DISPATCH_BATCH_LIMIT = 20;
