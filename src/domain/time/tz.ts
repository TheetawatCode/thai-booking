import { TZDate } from "@date-fns/tz";

export const BANGKOK_TZ = "Asia/Bangkok";

/** วันที่แบบปฏิทิน "YYYY-MM-DD" (ไม่มีเขตเวลาในตัว ตีความด้วยเขตเวลาของร้าน) */
export type DateKey = string;
/** เวลาแบบ "HH:mm" (00:00–23:59) */
export type HourMinute = string;

const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;
const HM = /^([01]\d|2[0-3]):([0-5]\d)$/;

function parseDateKey(key: DateKey): { y: number; m: number; d: number } {
  const match = DATE_KEY.exec(key);
  if (!match) throw new RangeError(`รูปแบบวันที่ต้องเป็น YYYY-MM-DD: ${key}`);
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) {
    throw new RangeError(`ไม่มีวันที่นี้ในปฏิทิน: ${key}`);
  }
  return { y, m, d };
}

/** แปลง "HH:mm" เป็นนาทีนับจากเที่ยงคืน */
export function hmToMinutes(hm: HourMinute): number {
  const match = HM.exec(hm);
  if (!match) throw new RangeError(`รูปแบบเวลาต้องเป็น HH:mm: ${hm}`);
  return Number(match[1]) * 60 + Number(match[2]);
}

export function minutesToHm(minutes: number): HourMinute {
  const h = String(Math.floor(minutes / 60)).padStart(2, "0");
  const m = String(minutes % 60).padStart(2, "0");
  return `${h}:${m}`;
}

/** วันที่ในเขตเวลาของร้าน ณ ช่วงเวลาที่ให้ */
export function bangkokDateKey(instant: Date, tz: string = BANGKOK_TZ): DateKey {
  const zoned = new TZDate(instant.getTime(), tz);
  const y = String(zoned.getFullYear()).padStart(4, "0");
  const m = String(zoned.getMonth() + 1).padStart(2, "0");
  const d = String(zoned.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** ช่วงเวลา (UTC) ของ "วันที่ + HH:mm" ในเขตเวลาของร้าน */
export function instantAt(date: DateKey, hm: HourMinute, tz: string = BANGKOK_TZ): Date {
  const { y, m, d } = parseDateKey(date);
  const minutes = hmToMinutes(hm);
  const zoned = new TZDate(y, m - 1, d, Math.floor(minutes / 60), minutes % 60, 0, 0, tz);
  return new Date(zoned.getTime());
}

export function startOfDay(date: DateKey, tz: string = BANGKOK_TZ): Date {
  return instantAt(date, "00:00", tz);
}

export function addDays(date: DateKey, days: number): DateKey {
  const { y, m, d } = parseDateKey(date);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** วันในสัปดาห์ของวันที่แบบปฏิทิน: 0 = อาทิตย์ … 6 = เสาร์ */
export function weekdayOf(date: DateKey): number {
  const { y, m, d } = parseDateKey(date);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}
