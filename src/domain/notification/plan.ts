/**
 * วางแผนงานแจ้งเตือนจากเหตุการณ์ของนัด (Spec §9.1–9.2) โค้ดล้วน ไม่แตะฐานข้อมูลและนาฬิกาจริง
 * service ฝั่งเซิร์ฟเวอร์นำผลไปเขียน NotificationJob ใน transaction เดียวกับการเปลี่ยนนัด
 */
import type { BookingStatus } from "../booking";

export const NOTIFICATION_TEMPLATES = [
  /** จองสำเร็จ (CONFIRMED ทันที) */
  "BOOKED",
  /** ได้รับคำขอ (PENDING รอร้านยืนยัน) */
  "REQUESTED",
  /** ร้านยืนยันนัด (PENDING → CONFIRMED) */
  "CONFIRMED",
  "REMINDER_24H",
  "REMINDER_2H",
  "RESCHEDULED",
  "CANCELLED",
] as const;
export type NotificationTemplate = (typeof NOTIFICATION_TEMPLATES)[number];

export type NotificationChannel = "EMAIL" | "LINE";

export type NotificationEvent =
  "CREATED" | "CONFIRMED" | "RESCHEDULED" | "CANCELLED" | "COMPLETED" | "NO_SHOW";

export interface PlanInput {
  event: NotificationEvent;
  bookingId: string;
  /** เวลาเริ่มนัดหลังการเปลี่ยนแปลง */
  startsAt: Date;
  /** สถานะนัดหลังการเปลี่ยนแปลง */
  status: BookingStatus;
  /** นัดมี contactEmail หรือไม่ */
  hasEmail: boolean;
  /** นัดผูก LINE แล้วหรือยัง (contactLineUserId) */
  lineLinked: boolean;
  now: Date;
}

export interface PlannedJob {
  channel: NotificationChannel;
  template: NotificationTemplate;
  sendAt: Date;
  idempotencyKey: string;
}

/**
 * งานที่ค้างอยู่ (PENDING) ที่ต้องยกเลิกก่อนสร้างงานใหม่
 * - REMINDERS: เฉพาะงานเตือน (เลื่อนนัด / จบนัด)
 * - ALL: ทุกงาน (ยกเลิกนัด)
 */
export type CancelScope = "NONE" | "REMINDERS" | "ALL";

export interface NotificationPlan {
  cancel: CancelScope;
  jobs: PlannedJob[];
}

const HOUR = 60 * 60_000;

/** การเตือนก่อนนัด: 24 ชม. ทั้งอีเมลและ LINE, 2 ชม. เฉพาะ LINE (Spec §9.1) */
const REMINDERS: {
  template: NotificationTemplate;
  beforeMs: number;
  channels: NotificationChannel[];
}[] = [
  { template: "REMINDER_24H", beforeMs: 24 * HOUR, channels: ["EMAIL", "LINE"] },
  { template: "REMINDER_2H", beforeMs: 2 * HOUR, channels: ["LINE"] },
];

/** `{bookingId}:{template}:{channel}:{startsAt ISO}` (Spec §9.2) */
export function idempotencyKey(
  bookingId: string,
  template: NotificationTemplate,
  channel: NotificationChannel,
  startsAt: Date,
): string {
  return `${bookingId}:${template}:${channel}:${startsAt.toISOString()}`;
}

export function planNotifications(input: PlanInput): NotificationPlan {
  const jobs: PlannedJob[] = [];
  const add = (template: NotificationTemplate, channel: NotificationChannel, sendAt: Date) => {
    jobs.push({
      channel,
      template,
      sendAt,
      idempotencyKey: idempotencyKey(input.bookingId, template, channel, input.startsAt),
    });
  };

  /** ข้อความทันที: อีเมลเมื่อมีอีเมล ส่วน LINE เมื่อผูกแล้ว ณ ตอนนี้ */
  const immediate = (template: NotificationTemplate) => {
    if (input.hasEmail) add(template, "EMAIL", input.now);
    if (input.lineLinked) add(template, "LINE", input.now);
  };

  /**
   * การเตือนตั้งเฉพาะนัดที่ยืนยันแล้ว และข้ามการเตือนที่ถึงเวลาไปแล้ว
   * งาน LINE สร้างเสมอ เพราะลูกค้าผูก LINE ได้หลังจอง dispatcher จะเช็กผู้รับตอนส่ง
   */
  const reminders = () => {
    if (input.status !== "CONFIRMED") return;
    for (const r of REMINDERS) {
      const sendAt = new Date(input.startsAt.getTime() - r.beforeMs);
      if (sendAt.getTime() <= input.now.getTime()) continue;
      for (const channel of r.channels) {
        if (channel === "EMAIL" && !input.hasEmail) continue;
        add(r.template, channel, sendAt);
      }
    }
  };

  switch (input.event) {
    case "CREATED":
      immediate(input.status === "PENDING" ? "REQUESTED" : "BOOKED");
      reminders();
      return { cancel: "NONE", jobs };
    case "CONFIRMED":
      immediate("CONFIRMED");
      reminders();
      return { cancel: "NONE", jobs };
    case "RESCHEDULED":
      immediate("RESCHEDULED");
      reminders();
      return { cancel: "REMINDERS", jobs };
    case "CANCELLED":
      immediate("CANCELLED");
      return { cancel: "ALL", jobs };
    case "COMPLETED":
    case "NO_SHOW":
      return { cancel: "REMINDERS", jobs };
  }
}
