/** ข้อความไทยของความล้มเหลวฝั่งหลังบ้าน (บอกวิธีแก้) */
const MESSAGES: Record<string, string> = {
  FORBIDDEN: "บัญชีนี้ไม่มีสิทธิ์ทำรายการนี้ ติดต่อเจ้าของร้านหากต้องการสิทธิ์เพิ่ม",
  UNAUTHENTICATED: "เซสชันหมดอายุหรือยังไม่ได้เข้าสู่ระบบ กรุณาเข้าสู่ระบบอีกครั้ง",
  NOT_FOUND: "ไม่พบรายการนี้ในร้านที่เลือก ลองโหลดหน้าใหม่",
  INVALID_INPUT: "ข้อมูลไม่ถูกต้อง กรุณาตรวจสอบแล้วลองใหม่อีกครั้ง",
  VERSION_CONFLICT: "นัดนี้เพิ่งถูกเปลี่ยนจากที่อื่น กรุณาโหลดหน้าใหม่แล้วลองอีกครั้ง",
  INVALID_TRANSITION: "ทำรายการนี้ไม่ได้ในสถานะปัจจุบันของนัด",
  NOT_STARTED_YET: "กดเสร็จสิ้นหรือไม่มาตามนัดได้หลังถึงเวลาเริ่มนัดเท่านั้น",
  SLOT_UNAVAILABLE: "ช่วงเวลานี้จองไม่ได้ (นอกเวลาทำการหรือเป็นวันหยุด) เลือกเวลาจากรายการใหม่",
  SLOT_TAKEN: "ช่วงเวลานี้มีนัดอื่นอยู่แล้ว เลือกเวลาใกล้เคียงด้านล่างหรือเลือกเวลาใหม่",
  ANY_NOT_ALLOWED: "กรุณาเลือกผู้ให้บริการ",
  CUTOFF_PASSED: "เลื่อนนัดนี้ไม่ได้ในขณะนี้",
  LIMIT_REACHED: "นัดนี้เลื่อนครบจำนวนครั้งที่ร้านตั้งไว้แล้ว",
  INVALID_STATUS: "นัดนี้อยู่ในสถานะที่เลื่อนไม่ได้แล้ว (เสร็จสิ้น ยกเลิก หรือไม่มาตามนัด)",
};

export function adminFailureMessage(failure: {
  code: string;
  issues?: { message: string }[];
}): string {
  if (failure.code === "INVALID_INPUT" && failure.issues?.[0]) return failure.issues[0].message;
  return MESSAGES[failure.code] ?? MESSAGES["INVALID_INPUT"]!;
}
