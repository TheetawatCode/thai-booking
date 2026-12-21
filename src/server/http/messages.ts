import type { Failure } from "@/server/booking";

const GENERIC: Record<string, string> = {
  NOT_FOUND: "ไม่พบนัดนี้ ตรวจสอบลิงก์อีกครั้ง หรือติดต่อร้าน",
  TOKEN_EXPIRED: "ลิงก์นี้หมดอายุแล้ว (ใช้ได้ถึง 7 วันหลังนัดจบ) หากต้องการจองใหม่ กลับไปที่หน้าร้าน",
  ANY_NOT_ALLOWED: "ร้านนี้ไม่เปิดให้เลือก “ไม่ระบุ” กรุณาเลือกผู้ให้บริการ",
  SLOT_UNAVAILABLE: "เวลาที่เลือกจองไม่ได้ กรุณาเลือกเวลาจากรายการใหม่อีกครั้ง",
  SLOT_TAKEN: "ช่วงเวลานี้เพิ่งถูกจองไป กรุณาเลือกเวลาใกล้เคียงด้านล่าง",
  VERSION_CONFLICT: "นัดนี้เพิ่งถูกเปลี่ยนจากที่อื่น กรุณาโหลดหน้าใหม่แล้วลองอีกครั้ง",
  INVALID_TRANSITION: "ทำรายการนี้ไม่ได้ในสถานะปัจจุบันของนัด",
  INVALID_INPUT: "ข้อมูลที่ส่งมาไม่ถูกต้อง กรุณาตรวจสอบแล้วลองใหม่อีกครั้ง",
  NOT_STARTED_YET: "ยังไม่ถึงเวลานัด",
};

export const FAILURE_STATUS: Record<string, number> = {
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  TOKEN_EXPIRED: 410,
  ANY_NOT_ALLOWED: 422,
  SLOT_UNAVAILABLE: 409,
  SLOT_TAKEN: 409,
  VERSION_CONFLICT: 409,
  INVALID_TRANSITION: 409,
  CUTOFF_PASSED: 409,
  LIMIT_REACHED: 409,
  INVALID_STATUS: 409,
};

/** ข้อความไทยของความล้มเหลว ส่วนเหตุผลของ policy (cutoff/จำนวนครั้ง/สถานะ) ผู้เรียกส่ง `policyMessage` มาให้ */
export function failureMessage(failure: Failure, policyMessage?: string): string {
  if (failure.code === "INVALID_INPUT")
    return failure.issues[0]?.message ?? GENERIC["INVALID_INPUT"]!;
  if (
    failure.code === "CUTOFF_PASSED" ||
    failure.code === "LIMIT_REACHED" ||
    failure.code === "INVALID_STATUS"
  ) {
    return policyMessage ?? "ทำรายการนี้ไม่ได้ กรุณาติดต่อร้านโดยตรง";
  }
  return GENERIC[failure.code] ?? GENERIC["INVALID_INPUT"]!;
}
