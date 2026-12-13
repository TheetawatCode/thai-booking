/** นาฬิกาที่ฉีดเข้ามาใน domain (ห้ามเรียก new Date()/Date.now() ตรงๆ) */
export interface Clock {
  now(): Date;
}

export interface FakeClock extends Clock {
  set(instant: Date | string): void;
  advanceMinutes(minutes: number): void;
}

function toValidDate(instant: Date | string): Date {
  const date = new Date(instant);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`อ่านเวลาไม่ได้: ${String(instant)}`);
  }
  return date;
}

/** นาฬิกาจำลองสำหรับเทสต์: ไม่เดินเอง ผลซ้ำเดิมทุกครั้ง */
export function createFakeClock(start: Date | string): FakeClock {
  let current = toValidDate(start).getTime();
  return {
    now: () => new Date(current),
    set: (instant) => {
      current = toValidDate(instant).getTime();
    },
    advanceMinutes: (minutes) => {
      current += minutes * 60_000;
    },
  };
}
