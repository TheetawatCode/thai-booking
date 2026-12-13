/** ช่วงเวลาแบบครึ่งเปิด [start, end) */
export interface Interval {
  start: Date;
  end: Date;
}

export function overlaps(a: Interval, b: Interval): boolean {
  return a.start.getTime() < b.end.getTime() && b.start.getTime() < a.end.getTime();
}

/** เรียงและรวมช่วงที่เหลื่อมหรือต่อกัน ทิ้งช่วงที่ว่างเปล่า */
export function mergeIntervals(list: readonly Interval[]): Interval[] {
  const sorted = list
    .filter((x) => x.start.getTime() < x.end.getTime())
    .toSorted((a, b) => a.start.getTime() - b.start.getTime());
  const out: Interval[] = [];
  for (const item of sorted) {
    const last = out[out.length - 1];
    if (last && item.start.getTime() <= last.end.getTime()) {
      if (item.end.getTime() > last.end.getTime()) last.end = item.end;
    } else {
      out.push({ start: item.start, end: item.end });
    }
  }
  return out;
}

export function intersect(a: readonly Interval[], b: readonly Interval[]): Interval[] {
  const left = mergeIntervals(a);
  const right = mergeIntervals(b);
  const out: Interval[] = [];
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    const start = Math.max(left[i].start.getTime(), right[j].start.getTime());
    const end = Math.min(left[i].end.getTime(), right[j].end.getTime());
    if (start < end) out.push({ start: new Date(start), end: new Date(end) });
    if (left[i].end.getTime() < right[j].end.getTime()) i++;
    else j++;
  }
  return out;
}

/** ตัดช่วง `cuts` ออกจาก `base` */
export function subtract(base: readonly Interval[], cuts: readonly Interval[]): Interval[] {
  const mergedCuts = mergeIntervals(cuts);
  const out: Interval[] = [];
  for (const piece of mergeIntervals(base)) {
    let cursor = piece.start.getTime();
    const end = piece.end.getTime();
    for (const cut of mergedCuts) {
      if (cut.end.getTime() <= cursor) continue;
      if (cut.start.getTime() >= end) break;
      if (cut.start.getTime() > cursor) {
        out.push({ start: new Date(cursor), end: cut.start });
      }
      cursor = Math.max(cursor, cut.end.getTime());
    }
    if (cursor < end) out.push({ start: new Date(cursor), end: new Date(end) });
  }
  return out;
}
