/**
 * เทมเพลตข้อความภาษาไทย (Spec §9.1): อีเมล HTML + ข้อความล้วน และข้อความ LINE
 * ทุกข้อความมีชื่อร้าน บริการ วันที่ พ.ศ. เวลา และลิงก์จัดการนัด
 */
import { formatThaiDate, formatThaiTime } from "../time";
import type { NotificationTemplate } from "./plan";

export interface MessageData {
  template: NotificationTemplate;
  tenantName: string;
  serviceName: string;
  /** คำเรียกผู้ให้บริการของร้าน เช่น "ช่าง" "คอร์ต" */
  resourceLabel: string;
  resourceName: string | null;
  /** ชื่อจาก Booking.contactName เท่านั้น */
  contactName: string;
  startsAt: Date;
  endsAt: Date;
  timezone: string;
  manageUrl: string;
}

export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

export interface LineContent {
  text: string;
}

const COPY: Record<NotificationTemplate, { title: string; intro: string; linkLabel: string }> = {
  BOOKED: {
    title: "จองคิวสำเร็จ",
    intro: "การจองของคุณได้รับการยืนยันแล้ว",
    linkLabel: "ดู เลื่อน หรือยกเลิกนัด",
  },
  REQUESTED: {
    title: "ได้รับคำขอจองคิวแล้ว",
    intro: "ร้านได้รับคำขอของคุณแล้ว และจะแจ้งอีกครั้งเมื่อร้านยืนยันนัด",
    linkLabel: "ดู เลื่อน หรือยกเลิกนัด",
  },
  CONFIRMED: {
    title: "ร้านยืนยันนัดแล้ว",
    intro: "ร้านยืนยันนัดของคุณเรียบร้อยแล้ว",
    linkLabel: "ดู เลื่อน หรือยกเลิกนัด",
  },
  REMINDER_24H: {
    title: "เตือนนัดพรุ่งนี้",
    intro: "อีก 24 ชั่วโมงจะถึงเวลานัดของคุณ",
    linkLabel: "ดู เลื่อน หรือยกเลิกนัด",
  },
  REMINDER_2H: {
    title: "อีก 2 ชั่วโมงถึงเวลานัด",
    intro: "อีก 2 ชั่วโมงจะถึงเวลานัดของคุณ",
    linkLabel: "ดูรายละเอียดนัด",
  },
  RESCHEDULED: {
    title: "เลื่อนนัดเรียบร้อยแล้ว",
    intro: "นัดของคุณถูกเลื่อนเป็นเวลาใหม่ตามรายละเอียดด้านล่าง",
    linkLabel: "ดู เลื่อน หรือยกเลิกนัด",
  },
  CANCELLED: {
    title: "ยกเลิกนัดแล้ว",
    intro: "นัดด้านล่างถูกยกเลิกแล้ว หากต้องการจองใหม่ กรุณาจองผ่านหน้าร้านอีกครั้ง",
    linkLabel: "ดูรายละเอียดนัด",
  },
};

const DEMO_NOTE = "ข้อความนี้มาจากเว็บไซต์สาธิต · ข้อมูลทั้งหมดเป็นข้อมูลสมมติ";

function details(d: MessageData): [string, string][] {
  const rows: [string, string][] = [
    ["ร้าน", d.tenantName],
    ["บริการ", d.serviceName],
  ];
  if (d.resourceName) rows.push([d.resourceLabel, d.resourceName]);
  rows.push(
    ["วันที่", formatThaiDate(d.startsAt, { tz: d.timezone })],
    [
      "เวลา",
      `${formatThaiTime(d.startsAt, d.timezone)}–${formatThaiTime(d.endsAt, d.timezone)} น.`,
    ],
  );
  return rows;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function renderEmail(d: MessageData): EmailContent {
  const copy = COPY[d.template];
  const rows = details(d);
  const subject = `${copy.title} · ${d.tenantName}`;

  const text = [
    `สวัสดีคุณ${d.contactName}`,
    "",
    copy.intro,
    "",
    ...rows.map(([k, v]) => `${k}: ${v}`),
    "",
    `${copy.linkLabel}: ${d.manageUrl}`,
    "",
    DEMO_NOTE,
  ].join("\n");

  const e = escapeHtml;
  const html = [
    "<!doctype html>",
    '<html lang="th">',
    '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${e(subject)}</title></head>`,
    '<body style="margin:0;padding:16px;font-family:sans-serif;font-size:16px;line-height:1.6">',
    `<h1 style="font-size:20px;margin:0 0 12px">${e(copy.title)}</h1>`,
    `<p style="margin:0 0 12px">สวัสดีคุณ${e(d.contactName)}</p>`,
    `<p style="margin:0 0 12px">${e(copy.intro)}</p>`,
    '<table role="presentation" style="border-collapse:collapse;margin:0 0 16px">',
    ...rows.map(
      ([k, v]) =>
        `<tr><th scope="row" style="text-align:left;padding:4px 16px 4px 0;font-weight:600">${e(k)}</th><td style="padding:4px 0">${e(v)}</td></tr>`,
    ),
    "</table>",
    `<p style="margin:0 0 24px"><a href="${e(d.manageUrl)}" style="display:inline-block;padding:12px 16px;min-height:44px;box-sizing:border-box">${e(copy.linkLabel)}</a></p>`,
    `<p style="margin:0 0 8px;font-size:14px">หากปุ่มกดไม่ได้ ให้คัดลอกลิงก์นี้: ${e(d.manageUrl)}</p>`,
    `<p style="margin:0;font-size:14px">${e(DEMO_NOTE)}</p>`,
    "</body>",
    "</html>",
  ].join("\n");

  return { subject, html, text };
}

export function renderLine(d: MessageData): LineContent {
  const copy = COPY[d.template];
  const text = [
    `【${copy.title}】`,
    `สวัสดีคุณ${d.contactName}`,
    copy.intro,
    "",
    ...details(d).map(([k, v]) => `${k}: ${v}`),
    "",
    `${copy.linkLabel}: ${d.manageUrl}`,
    "",
    DEMO_NOTE,
  ].join("\n");
  return { text };
}
