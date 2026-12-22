/** ตรรกะล้วนของปฏิทินหลังบ้าน: พารามิเตอร์ใน URL, สัปดาห์, การจัดคอลัมน์ตาม resource และตำแหน่งบล็อกนัด */
import {
  addDays,
  bangkokDateKey,
  hmToMinutes,
  instantAt,
  startOfDay,
  weekdayOf,
  type DateKey,
  type HourMinute,
} from "../time";

export type CalendarView = "day" | "week";

export interface CalendarBooking {
  id: string;
  resourceId: string;
  startsAt: Date;
  endsAt: Date;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MIN = 60_000;
const DEFAULT_RANGE = { startMin: 9 * 60, endMin: 18 * 60 };

/** วันที่ใน URL ต้องเป็นวันที่มีจริงรูปแบบ YYYY-MM-DD ไม่งั้นใช้วันนี้ */
export function parseCalendarDate(raw: string | undefined, today: DateKey): DateKey {
  if (!raw || !DATE_RE.test(raw)) return today;
  try {
    return bangkokDateKey(startOfDay(raw)) === raw ? raw : today;
  } catch {
    return today; // วันที่ที่ไม่มีจริง เช่น 2027-02-30
  }
}

export function parseCalendarView(raw: string | undefined): CalendarView {
  return raw === "week" ? "week" : "day";
}

export function shiftDate(date: DateKey, days: number): DateKey {
  return addDays(date, days);
}

/** สัปดาห์เริ่มวันจันทร์ จบวันอาทิตย์ (ตัดสินใจไว้ใน docs/DECISIONS.md) */
export function weekOf(date: DateKey): { start: DateKey; days: DateKey[] } {
  const offset = (weekdayOf(date) + 6) % 7;
  const start = addDays(date, -offset);
  return { start, days: Array.from({ length: 7 }, (_, i) => addDays(start, i)) };
}

const byStart = <T extends CalendarBooking>(a: T, b: T) =>
  a.startsAt.getTime() - b.startsAt.getTime() || a.id.localeCompare(b.id);

export interface ResourceColumn<T extends CalendarBooking> {
  resourceId: string;
  bookings: T[];
}

/** คอลัมน์ตาม resource ตามลำดับที่ให้มา นัดของ resource ที่ไม่อยู่ในรายการ (เช่น ปิดใช้งาน) ต่อท้าย */
export function groupByResource<T extends CalendarBooking>(
  bookings: readonly T[],
  resourceIds: readonly string[],
): ResourceColumn<T>[] {
  const ids = [...resourceIds];
  for (const b of bookings) if (!ids.includes(b.resourceId)) ids.push(b.resourceId);
  return ids.map((resourceId) => ({
    resourceId,
    bookings: bookings.filter((b) => b.resourceId === resourceId).toSorted(byStart),
  }));
}

/** รายการบนมือถือ: เรียงตามเวลาเริ่ม แล้วตาม id เพื่อให้ผลเดิมทุกครั้ง */
export function agendaOrder<T extends CalendarBooking>(bookings: readonly T[]): T[] {
  return bookings.toSorted(byStart);
}

export interface GridRange {
  startMin: number;
  endMin: number;
}

/**
 * ช่วงนาทีของตารางรายวัน นับจาก 00:00 ของ "วันที่เปิด" (ค่าเกิน 1440 = หลังเที่ยงคืน)
 * ใช้เวลาเปิด–ปิดของร้าน แล้วขยายให้ครอบทุกนัดโดยปัดเป็นชั่วโมงเต็ม
 */
export function dayGridRange(
  date: DateKey,
  hours: { opensAt: HourMinute; closesAt: HourMinute } | null,
  bookings: readonly CalendarBooking[],
): GridRange {
  let { startMin, endMin } = DEFAULT_RANGE;
  if (hours) {
    startMin = hmToMinutes(hours.opensAt);
    endMin = hmToMinutes(hours.closesAt);
    if (endMin <= startMin) endMin += 1440;
  }
  const dayStart = instantAt(date, "00:00").getTime();
  for (const b of bookings) {
    const s = Math.floor((b.startsAt.getTime() - dayStart) / MIN / 60) * 60;
    const e = Math.ceil((b.endsAt.getTime() - dayStart) / MIN / 60) * 60;
    startMin = Math.min(startMin, s);
    endMin = Math.max(endMin, e);
  }
  return { startMin, endMin };
}

/** ตำแหน่งและความสูงของบล็อกนัดเป็นเปอร์เซ็นต์ของตาราง (ตัดไม่ให้ล้นขอบ) */
export function blockPosition(
  booking: CalendarBooking,
  date: DateKey,
  range: GridRange,
): { topPct: number; heightPct: number } {
  const dayStart = instantAt(date, "00:00").getTime();
  const total = range.endMin - range.startMin;
  const start = Math.max((booking.startsAt.getTime() - dayStart) / MIN, range.startMin);
  const end = Math.min((booking.endsAt.getTime() - dayStart) / MIN, range.endMin);
  return {
    topPct: ((start - range.startMin) / total) * 100,
    heightPct: (Math.max(end - start, 0) / total) * 100,
  };
}

export interface OpeningHours {
  opensAt: HourMinute;
  closesAt: HourMinute;
}

/**
 * "วันที่เปิด" ของนัด: ร้านที่ปิดหลังเที่ยงคืน (เช่น 16:00–01:00) นัด 00:30 ของวันอังคารยังเป็นของวันจันทร์
 * `hoursOf(weekday)` ให้เวลาทำการของวันนั้น (0 = อาทิตย์) หรือ null ถ้าปิด
 */
export function businessDate(
  startsAt: Date,
  hoursOf: (weekday: number) => OpeningHours | null,
): DateKey {
  const calendarDate = bangkokDateKey(startsAt);
  const previous = addDays(calendarDate, -1);
  const hours = hoursOf(weekdayOf(previous));
  if (hours && hmToMinutes(hours.closesAt) <= hmToMinutes(hours.opensAt)) {
    const sinceMidnight = (startsAt.getTime() - startOfDay(calendarDate).getTime()) / MIN;
    if (sinceMidnight < hmToMinutes(hours.closesAt)) return previous;
  }
  return calendarDate;
}
