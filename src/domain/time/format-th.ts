import { BANGKOK_TZ, weekdayOf, bangkokDateKey } from "./tz";

/** ชื่อวันแบบย่อ ตารางของเราเอง (0 = อาทิตย์) ไม่พึ่ง ICU เพราะผลต่างกันตามเวอร์ชัน Node */
export const THAI_WEEKDAY_SHORT = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."] as const;

export function formatThaiDate(
  instant: Date,
  options: { weekday?: boolean; tz?: string } = {},
): string {
  const tz = options.tz ?? BANGKOK_TZ;
  const dayMonthYear = new Intl.DateTimeFormat("th-TH-u-ca-buddhist", {
    timeZone: tz,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(instant);
  if (options.weekday === false) return dayMonthYear;
  const weekday = THAI_WEEKDAY_SHORT[weekdayOf(bangkokDateKey(instant, tz))];
  return `${weekday} ${dayMonthYear}`;
}

/** เวลาแบบ 24 ชั่วโมง HH:mm ในเขตเวลาของร้าน */
export function formatThaiTime(instant: Date, tz: string = BANGKOK_TZ): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(instant);
}
