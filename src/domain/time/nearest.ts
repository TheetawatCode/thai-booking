/**
 * เลือก `count` รายการที่จุดเริ่มใกล้ `target` ที่สุด (ไม่รวมจุดที่ตรงกับ target)
 * ระยะห่างเท่ากันให้ตัวที่เร็วกว่าก่อน แล้วคืนผลเรียงตามเวลา
 */
export function nearestStarts<T extends { start: Date }>(
  items: readonly T[],
  target: Date,
  count: number,
): T[] {
  const t = target.getTime();
  return items
    .filter((i) => i.start.getTime() !== t)
    .toSorted(
      (a, b) =>
        Math.abs(a.start.getTime() - t) - Math.abs(b.start.getTime() - t) ||
        a.start.getTime() - b.start.getTime(),
    )
    .slice(0, count)
    .toSorted((a, b) => a.start.getTime() - b.start.getTime());
}
