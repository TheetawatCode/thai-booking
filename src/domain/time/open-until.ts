import { formatThaiTime } from "./format-th";
import { BANGKOK_TZ, addDays, bangkokDateKey } from "./tz";
import { getOpenWindows, type TimeOffRange, type WorkingHoursRule } from "./working-windows";

export type OpenUntil =
  | { state: "until"; closesAt: Date; label: string }
  | { state: "ended"; label: string }
  | { state: "closed"; label: string };

/**
 * ข้อความ “เปิดถึง HH:MM” จากเวลาทำการจริงของ “วันนี้” (รวมช่วงที่ข้ามเที่ยงคืนของเมื่อวาน)
 * ใช้เวลาปิดท้ายสุดของวันนั้น ไม่ใช่เวลาเริ่มพัก
 */
export function openUntil(input: {
  shopHours: readonly WorkingHoursRule[];
  timeOff: readonly TimeOffRange[];
  now: Date;
  tz?: string;
}): OpenUntil {
  const tz = input.tz ?? BANGKOK_TZ;
  const today = bangkokDateKey(input.now, tz);
  const windowsOf = (date: string) =>
    getOpenWindows({ date, shopHours: input.shopHours, timeOff: input.timeOff, tz });

  const yesterday = windowsOf(addDays(today, -1)).at(-1);
  if (yesterday && yesterday.end.getTime() > input.now.getTime()) {
    return until(yesterday.end, tz);
  }
  const todays = windowsOf(today);
  const last = todays.at(-1);
  if (!last) return { state: "closed", label: "วันนี้ร้านปิดทำการ" };
  if (last.end.getTime() <= input.now.getTime()) {
    return { state: "ended", label: "วันนี้ปิดทำการแล้ว" };
  }
  return until(last.end, tz);
}

function until(closesAt: Date, tz: string): OpenUntil {
  return { state: "until", closesAt, label: `เปิดถึง ${formatThaiTime(closesAt, tz)}` };
}
