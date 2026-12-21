import { BANGKOK_TZ } from "@/domain/time";

export interface IcsInput {
  uid: string;
  summary: string;
  description?: string;
  location?: string;
  startsAt: Date;
  endsAt: Date;
  /** เวลาปัจจุบันจาก Clock (ใช้เป็น DTSTAMP) */
  now: Date;
  sequence?: number;
}

const pad = (n: number) => String(n).padStart(2, "0");

function local(instant: Date): string {
  const z = new Date(instant.getTime() + 7 * 3_600_000); // Asia/Bangkok = UTC+7 ไม่มีเวลาออมแสง
  return `${z.getUTCFullYear()}${pad(z.getUTCMonth() + 1)}${pad(z.getUTCDate())}T${pad(z.getUTCHours())}${pad(z.getUTCMinutes())}${pad(z.getUTCSeconds())}`;
}

function utc(instant: Date): string {
  return `${instant.getUTCFullYear()}${pad(instant.getUTCMonth() + 1)}${pad(instant.getUTCDate())}T${pad(instant.getUTCHours())}${pad(instant.getUTCMinutes())}${pad(instant.getUTCSeconds())}Z`;
}

function escapeText(text: string): string {
  return text
    .replaceAll("\\", "\\\\")
    .replaceAll(";", "\;")
    .replaceAll(",", "\\,")
    .replaceAll(/\r?\n/g, "\\n");
}

/** พับบรรทัดที่ยาวเกิน 75 ไบต์ โดยไม่ตัดกลางตัวอักษร UTF-8 */
function fold(line: string): string[] {
  const out: string[] = [];
  let current = "";
  let bytes = 0;
  let limit = 75;
  for (const ch of line) {
    const b = Buffer.byteLength(ch, "utf8");
    if (bytes + b > limit) {
      out.push(current);
      current = " ";
      bytes = 1;
      limit = 75;
    }
    current += ch;
    bytes += b;
  }
  out.push(current);
  return out;
}

export function buildBookingIcs(input: IcsInput): string {
  if (input.endsAt.getTime() <= input.startsAt.getTime()) {
    throw new RangeError("เวลาจบต้องหลังเวลาเริ่ม");
  }
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//thai-booking//demo//TH",
    "CALSCALE:GREGORIAN",
    "BEGIN:VTIMEZONE",
    `TZID:${BANGKOK_TZ}`,
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:+0700",
    "TZOFFSETTO:+0700",
    "TZNAME:ICT",
    "END:STANDARD",
    "END:VTIMEZONE",
    "BEGIN:VEVENT",
    `UID:${input.uid}`,
    `DTSTAMP:${utc(input.now)}`,
    `SEQUENCE:${input.sequence ?? 0}`,
    "STATUS:CONFIRMED",
    `DTSTART;TZID=${BANGKOK_TZ}:${local(input.startsAt)}`,
    `DTEND;TZID=${BANGKOK_TZ}:${local(input.endsAt)}`,
    `SUMMARY:${escapeText(input.summary)}`,
    ...(input.description ? [`DESCRIPTION:${escapeText(input.description)}`] : []),
    ...(input.location ? [`LOCATION:${escapeText(input.location)}`] : []),
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.flatMap(fold).join("\r\n") + "\r\n";
}
