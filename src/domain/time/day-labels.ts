import { THAI_WEEKDAY_SHORT, formatThaiTime } from "./format-th";
import { BANGKOK_TZ, addDays, bangkokDateKey, weekdayOf, type DateKey } from "./tz";

/** `count` วันต่อเนื่องเริ่มที่ `from` (วันที่ในเขตเวลาร้าน) */
export function dateRange(from: DateKey, count: number): DateKey[] {
  return Array.from({ length: count }, (_, i) => addDays(from, i));
}

/** ป้ายบนแถบเลือกวัน: วันนี้, พรุ่งนี้, ส. 19 */
export function formatDayChip(date: DateKey, today: DateKey): string {
  if (date === today) return "วันนี้";
  if (date === addDays(today, 1)) return "พรุ่งนี้";
  return `${THAI_WEEKDAY_SHORT[weekdayOf(date)]} ${Number(date.slice(8, 10))}`;
}

/** เวลาว่างเร็วสุดแบบสั้น: "14:30" (วันนี้), "พรุ่งนี้ 10:00", "ส. 19 ธ.ค. 16:00" */
export function formatEarliest(start: Date, now: Date, tz: string = BANGKOK_TZ): string {
  const time = formatThaiTime(start, tz);
  const day = bangkokDateKey(start, tz);
  const today = bangkokDateKey(now, tz);
  if (day === today) return time;
  if (day === addDays(today, 1)) return `พรุ่งนี้ ${time}`;
  const dayMonth = new Intl.DateTimeFormat("th-TH-u-ca-buddhist", {
    timeZone: tz,
    day: "numeric",
    month: "short",
  }).format(start);
  return `${THAI_WEEKDAY_SHORT[weekdayOf(day)]} ${dayMonth} ${time}`;
}
