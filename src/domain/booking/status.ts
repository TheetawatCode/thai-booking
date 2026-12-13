export const BOOKING_STATUSES = [
  "PENDING",
  "CONFIRMED",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/** สถานะที่ยังบังช่วงเวลา (ตรงกับ WHERE ของ exclusion constraint booking_no_overlap) */
export const ACTIVE_STATUSES = ["PENDING", "CONFIRMED"] as const satisfies readonly BookingStatus[];

export type BookingAction = "confirm" | "complete" | "no_show" | "cancel";

export type TransitionResult =
  { ok: true; to: BookingStatus } | { ok: false; reason: "INVALID_TRANSITION" | "NOT_STARTED_YET" };

/** ตาราง Spec §6.3: [สถานะปัจจุบัน][action] → สถานะถัดไป */
const TRANSITIONS: Partial<Record<BookingStatus, Partial<Record<BookingAction, BookingStatus>>>> = {
  PENDING: { confirm: "CONFIRMED", cancel: "CANCELLED" },
  CONFIRMED: { complete: "COMPLETED", no_show: "NO_SHOW", cancel: "CANCELLED" },
};

/** action ที่ทำได้หลังเวลาเริ่มนัดเท่านั้น */
const AFTER_START: ReadonlySet<BookingAction> = new Set(["complete", "no_show"]);

export function isActive(status: BookingStatus): boolean {
  return (ACTIVE_STATUSES as readonly BookingStatus[]).includes(status);
}

export function isTerminal(status: BookingStatus): boolean {
  return TRANSITIONS[status] === undefined;
}

/** เปลี่ยนสถานะตามเครื่องสถานะ (ไม่ตรวจ cutoff ของลูกค้า ซึ่งเป็นหน้าที่ของ canCancel) */
export function transition(
  status: BookingStatus,
  action: BookingAction,
  ctx: { startsAt: Date; now: Date },
): TransitionResult {
  const to = TRANSITIONS[status]?.[action];
  if (to === undefined) return { ok: false, reason: "INVALID_TRANSITION" };
  if (AFTER_START.has(action) && ctx.now.getTime() < ctx.startsAt.getTime()) {
    return { ok: false, reason: "NOT_STARTED_YET" };
  }
  return { ok: true, to };
}
