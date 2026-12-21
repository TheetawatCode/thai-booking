import type { BookingPolicy, PolicyReason } from "./policy";
import type { BookingStatus } from "./status";

/** ระยะ cutoff เป็นภาษาไทย เช่น 180 → "3 ชั่วโมง" */
export function formatCutoff(min: number): string {
  if (min >= 1440 && min % 1440 === 0) return `${min / 1440} วัน`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m} นาที`;
  return m === 0 ? `${h} ชั่วโมง` : `${h} ชั่วโมง ${m} นาที`;
}

const STATUS_TEXT: Partial<Record<BookingStatus, string>> = {
  CANCELLED: "นัดนี้ยกเลิกไปแล้ว",
  COMPLETED: "นัดนี้เสร็จสิ้นแล้ว",
  NO_SHOW: "นัดนี้ถูกบันทึกว่าไม่มาตามนัด",
};

/** เหตุผลที่ลูกค้ายกเลิก/เลื่อนไม่ได้ เป็นภาษาไทยที่บอกว่าต้องทำอย่างไรต่อ */
export function policyReasonMessage(
  action: "cancel" | "reschedule",
  reason: PolicyReason,
  ctx: {
    policy: Pick<BookingPolicy, "cancelCutoffMin" | "rescheduleCutoffMin" | "maxReschedules">;
    status: BookingStatus;
  },
): string {
  const verb = action === "cancel" ? "ยกเลิก" : "เลื่อนนัด";
  switch (reason) {
    case "CUTOFF_PASSED": {
      const cutoff =
        action === "cancel" ? ctx.policy.cancelCutoffMin : ctx.policy.rescheduleCutoffMin;
      return `${verb}เองได้ถึง ${formatCutoff(cutoff)}ก่อนเวลานัด ตอนนี้เลยเวลานั้นแล้ว กรุณาติดต่อร้านโดยตรง`;
    }
    case "LIMIT_REACHED":
      return `เลื่อนนัดครบ ${ctx.policy.maxReschedules} ครั้งแล้ว ร้านให้เลื่อนได้ไม่เกิน ${ctx.policy.maxReschedules} ครั้ง หากต้องการเปลี่ยนอีก กรุณาติดต่อร้านโดยตรง`;
    case "INVALID_STATUS":
      return STATUS_TEXT[ctx.status] ?? `ไม่สามารถ${verb}นัดนี้ได้ในสถานะปัจจุบัน กรุณาติดต่อร้าน`;
  }
}
