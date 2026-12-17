/**
 * การเลือกช่องในตารางเวลา × คอร์ต (หน้าร้านคอร์ต C1): จองต่อเนื่องในคอร์ตเดียว 1–3 ชั่วโมง
 * ไม่รู้จักเวลาจริง ทำงานกับ "ลำดับแถว" ส่วนว่างจองได้ไหม (รวมเพดานจำนวนชั่วโมง) ให้ผู้เรียกบอกผ่าน canBook
 * ซึ่งมาจากผลของ Time Engine
 */
export interface GridSelection {
  resourceId: string;
  /** ลำดับแถวของชั่วโมงแรก */
  startIndex: number;
  slots: number;
}

export interface GridTap {
  resourceId: string;
  index: number;
}

/** ช่วงที่เริ่มแถว `start` ยาว `slots` ชั่วโมงของ resource นี้จองได้หรือไม่ */
export type CanBook = (resourceId: string, start: number, slots: number) => boolean;

export function tapGridCell(
  current: GridSelection | null,
  tap: GridTap,
  canBook: CanBook,
): GridSelection | null {
  const single = (): GridSelection | null =>
    canBook(tap.resourceId, tap.index, 1)
      ? { resourceId: tap.resourceId, startIndex: tap.index, slots: 1 }
      : current;

  if (!current) return single();
  if (current.resourceId !== tap.resourceId) return single();

  const end = current.startIndex + current.slots; // แถวถัดจากช่วงที่เลือก
  if (tap.index >= current.startIndex && tap.index < end) return shrink(current, tap.index);

  if (tap.index === end) {
    return canBook(current.resourceId, current.startIndex, current.slots + 1)
      ? { ...current, slots: current.slots + 1 }
      : current;
  }
  if (tap.index === current.startIndex - 1) {
    return canBook(current.resourceId, tap.index, current.slots + 1)
      ? { ...current, startIndex: tap.index, slots: current.slots + 1 }
      : current;
  }
  return single();
}

/** แตะช่องที่เลือกอยู่: แถวแรก = ตัดแถวแรกออก, แถวอื่น = เหลือส่วนก่อนหน้าช่องนั้น, ช่องเดียว = ยกเลิก */
function shrink(current: GridSelection, index: number): GridSelection | null {
  if (current.slots === 1) return null;
  if (index === current.startIndex) {
    return { ...current, startIndex: current.startIndex + 1, slots: current.slots - 1 };
  }
  return { ...current, slots: index - current.startIndex };
}
