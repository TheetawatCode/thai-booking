import type { BookingStatus } from "../booking";
import { statusDisplay } from "../booking";
import { formatThaiDate, formatThaiTime } from "../time";

/** เบอร์ที่เก็บเป็นตัวเลขล้วน → 081-555-0001 (รูปแบบอื่นแสดงตามเดิม) */
export function formatPhoneTh(digits: string): string {
  if (/^\d{10}$/.test(digits))
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  if (/^\d{9}$/.test(digits))
    return `${digits.slice(0, 2)}-${digits.slice(2, 5)}-${digits.slice(5)}`;
  return digits;
}

export type EventActor = "CUSTOMER" | "STAFF" | "SYSTEM";

const ACTORS: Record<EventActor, string> = {
  CUSTOMER: "ลูกค้า",
  STAFF: "พนักงาน",
  SYSTEM: "ระบบ",
};

export function actorLabel(actor: EventActor): string {
  return ACTORS[actor];
}

const TEMPLATES: Record<string, string> = {
  BOOKED: "จองสำเร็จ",
  REQUESTED: "ได้รับคำขอจอง",
  CONFIRMED: "ยืนยันนัดแล้ว",
  REMINDER_24H: "เตือนก่อนนัด 24 ชม.",
  REMINDER_2H: "เตือนก่อนนัด 2 ชม.",
  RESCHEDULED: "เลื่อนนัด",
  CANCELLED: "ยกเลิกนัด",
};

export function templateLabel(template: string): string {
  return TEMPLATES[template] ?? template;
}

export interface EventInput {
  type: "CREATED" | "RESCHEDULED" | "STATUS_CHANGED";
  actor: EventActor;
  at: Date;
  fromStatus?: BookingStatus | null;
  toStatus?: BookingStatus | null;
  meta?: unknown;
}

export interface EventDescription {
  title: string;
  actor: string;
  detail?: string;
}

const record = (v: unknown): Record<string, unknown> | null =>
  v !== null && typeof v === "object" ? (v as Record<string, unknown>) : null;

function instantText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return `${formatThaiDate(d)} ${formatThaiTime(d)}`;
}

const statusLabel = (s: BookingStatus | null | undefined) => (s ? statusDisplay(s).label : "");

/** ข้อความประวัตินัดภาษาไทยสำหรับหน้ารายละเอียด */
export function describeEvent(e: EventInput): EventDescription {
  const actor = actorLabel(e.actor);
  const meta = record(e.meta);
  if (e.type === "CREATED") {
    return { title: `สร้างนัด (${statusLabel(e.toStatus)})`, actor };
  }
  if (e.type === "RESCHEDULED") {
    const from = instantText(meta?.["fromStartsAt"]);
    const to = instantText(meta?.["toStartsAt"]);
    return from && to
      ? { title: "เลื่อนนัด", actor, detail: `จาก ${from} เป็น ${to}` }
      : { title: "เลื่อนนัด", actor };
  }
  const reason = typeof meta?.["reason"] === "string" && meta["reason"] ? meta["reason"] : null;
  const change = [statusLabel(e.fromStatus), statusLabel(e.toStatus)]
    .map((t, i) => (i === 0 ? t : `→ ${t}`))
    .filter(Boolean)
    .join(" ");
  const title = `เปลี่ยนสถานะ: ${change}`;
  return reason ? { title, actor, detail: `เหตุผล: ${reason}` } : { title, actor };
}
