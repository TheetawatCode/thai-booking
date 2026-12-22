import { isActive, transition, type BookingAction, type BookingStatus } from "../booking";

export interface ActionState {
  action: BookingAction;
  enabled: boolean;
  /** เหตุผลภาษาไทยเมื่อกดไม่ได้ */
  reason?: string;
}

const ORDER: BookingAction[] = ["confirm", "complete", "no_show", "cancel"];

const LABELS: Record<BookingAction, string> = {
  confirm: "ยืนยันนัด",
  complete: "เสร็จสิ้น",
  no_show: "ไม่มาตามนัด",
  cancel: "ยกเลิกนัด",
};

export function actionLabel(action: BookingAction): string {
  return LABELS[action];
}

/**
 * ปุ่มเปลี่ยนสถานะที่แสดงตามเครื่องสถานะ (Spec §6.3) โดยถามจาก `transition` ตัวเดียวกับที่ service ใช้
 * action ที่ไม่อยู่ในเครื่องสถานะของสถานะนี้ไม่แสดง ส่วนที่ติดเงื่อนไขเวลาแสดงแต่กดไม่ได้พร้อมเหตุผล
 */
export function availableActions(status: BookingStatus, startsAt: Date, now: Date): ActionState[] {
  const out: ActionState[] = [];
  for (const action of ORDER) {
    const r = transition(status, action, { startsAt, now });
    if (r.ok) out.push({ action, enabled: true });
    else if (r.reason === "NOT_STARTED_YET") {
      out.push({ action, enabled: false, reason: "ทำได้หลังถึงเวลาเริ่มนัดเท่านั้น" });
    }
  }
  return out;
}

/** staff เลื่อนนัดได้เฉพาะนัดที่ยังบังช่วงเวลา (ข้าม cutoff ได้ แต่ไม่ข้ามเครื่องสถานะ) */
export function canStaffReschedule(status: BookingStatus): boolean {
  return isActive(status);
}
