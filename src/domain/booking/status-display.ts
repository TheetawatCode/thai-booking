import type { BookingStatus } from "./status";

export type StatusTone = "success" | "warning" | "danger";

export interface StatusDisplay {
  /** คำกำกับตามรายการคงที่ของ design system */
  label: string;
  tone: StatusTone;
  /** ชื่อไอคอน (Lucide) ให้ชั้น UI แปลงเป็นคอมโพเนนต์ ทุกสถานะต้องมีไอคอนของตัวเอง */
  icon: "clock" | "circle-check" | "check-check" | "circle-x" | "user-x";
}

const DISPLAY: Record<BookingStatus, StatusDisplay> = {
  PENDING: { label: "รอยืนยัน", tone: "warning", icon: "clock" },
  CONFIRMED: { label: "ยืนยันแล้ว", tone: "success", icon: "circle-check" },
  COMPLETED: { label: "เสร็จสิ้น", tone: "success", icon: "check-check" },
  CANCELLED: { label: "ยกเลิก", tone: "danger", icon: "circle-x" },
  NO_SHOW: { label: "ไม่มาตามนัด", tone: "danger", icon: "user-x" },
};

export function statusDisplay(status: BookingStatus): StatusDisplay {
  return DISPLAY[status];
}
