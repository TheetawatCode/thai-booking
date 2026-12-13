import { intersect, mergeIntervals, subtract, type Interval } from "./intervals";
import {
  BANGKOK_TZ,
  addDays,
  hmToMinutes,
  instantAt,
  minutesToHm,
  weekdayOf,
  type DateKey,
  type HourMinute,
} from "./tz";

/** กฎเวลาทำการหนึ่งแถว (weekday: 0 = อาทิตย์) ถ้า closesAt <= opensAt แปลว่าปิดวันถัดไป */
export interface WorkingHoursRule {
  weekday: number;
  opensAt: HourMinute;
  closesAt: HourMinute;
  breakStart?: HourMinute | null;
  breakEnd?: HourMinute | null;
}

export interface TimeOffRange {
  startsAt: Date;
  endsAt: Date;
}

const DAY = 1440;

function atOffset(date: DateKey, minutes: number, tz: string): Date {
  const dayShift = Math.floor(minutes / DAY);
  return instantAt(addDays(date, dayShift), minutesToHm(minutes % DAY), tz);
}

/** ช่วงเปิดของกฎหนึ่งแถว ที่เปิดในวัน `date` หักช่วงพักแล้ว */
function windowsOfRule(rule: WorkingHoursRule, date: DateKey, tz: string): Interval[] {
  const opens = hmToMinutes(rule.opensAt);
  const closesRaw = hmToMinutes(rule.closesAt);
  if (closesRaw === opens) {
    throw new RangeError(`เวลาเปิดเท่ากับเวลาปิด (${rule.opensAt}) ไม่รองรับ`);
  }
  const closes = closesRaw > opens ? closesRaw : closesRaw + DAY;
  const whole: Interval = { start: atOffset(date, opens, tz), end: atOffset(date, closes, tz) };

  const hasStart = rule.breakStart != null;
  const hasEnd = rule.breakEnd != null;
  if (hasStart !== hasEnd) {
    throw new RangeError("ช่วงพักต้องมีทั้งเวลาเริ่มและเวลาจบ");
  }
  if (!hasStart || !hasEnd) return [whole];

  const bs = hmToMinutes(rule.breakStart as HourMinute);
  const be = hmToMinutes(rule.breakEnd as HourMinute);
  if (bs === be) throw new RangeError("ช่วงพักต้องมีความยาวมากกว่า 0");
  const startOffset = bs < opens ? bs + DAY : bs;
  const endOffset = startOffset + ((be - bs + DAY) % DAY);
  const rest: Interval = {
    start: atOffset(date, startOffset, tz),
    end: atOffset(date, endOffset, tz),
  };
  return subtract([whole], [rest]);
}

function windowsOfRules(rules: readonly WorkingHoursRule[], date: DateKey, tz: string): Interval[] {
  const weekday = weekdayOf(date);
  return mergeIntervals(
    rules.filter((r) => r.weekday === weekday).flatMap((r) => windowsOfRule(r, date, tz)),
  );
}

/**
 * ช่วงที่เปิดให้บริการของ "วันที่เปิด" = date (ช่วงที่ข้ามเที่ยงคืนนับเป็นของวันที่เปิด)
 * = เวลาร้าน ∩ เวลา resource (ถ้ามี) − ช่วงพัก − วันหยุด/ลางาน
 * resourceHours ว่างหรือ null = ใช้เวลาร้าน; ถ้ามีกฎแต่ไม่มีของวันนั้น = resource หยุดวันนั้น
 */
export function getOpenWindows(input: {
  date: DateKey;
  shopHours: readonly WorkingHoursRule[];
  resourceHours?: readonly WorkingHoursRule[] | null;
  timeOff: readonly TimeOffRange[];
  tz?: string;
}): Interval[] {
  const tz = input.tz ?? BANGKOK_TZ;
  const shop = windowsOfRules(input.shopHours, input.date, tz);
  const resourceRules = input.resourceHours ?? [];
  const base =
    resourceRules.length === 0
      ? shop
      : intersect(shop, windowsOfRules(resourceRules, input.date, tz));
  return subtract(
    base,
    input.timeOff.map((t) => ({ start: t.startsAt, end: t.endsAt })),
  );
}
