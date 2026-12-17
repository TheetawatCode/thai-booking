import { describe, expect, it } from "vitest";

import { tapGridCell, type GridSelection } from "./grid-select";

/** คอร์ต A ว่างแถว 0–4 (จองต่อเนื่องได้ไม่เกิน 3) คอร์ต B ว่างแถว 1–2 ส่วนแถว 3 ของ B เต็ม */
const FREE: Record<string, number[]> = { A: [0, 1, 2, 3, 4], B: [1, 2] };
const MAX = 3;
const canBook = (court: string, start: number, slots: number) =>
  slots <= MAX &&
  Array.from({ length: slots }, (_, k) => start + k).every((i) => FREE[court]?.includes(i));

const tap = (sel: GridSelection | null, court: string, index: number) =>
  tapGridCell(sel, { resourceId: court, index }, canBook);

describe("tapGridCell: เลือกช่องในตารางคอร์ตแบบต่อเนื่อง", () => {
  it("แตะช่องว่างตอนยังไม่เลือกอะไร = เลือกช่องนั้น 1 ชั่วโมง", () => {
    expect(tap(null, "A", 2)).toEqual({ resourceId: "A", startIndex: 2, slots: 1 });
  });

  it("แตะช่องที่เต็มตอนยังไม่เลือกอะไร ไม่เกิดการเลือก", () => {
    expect(tap(null, "B", 0)).toBeNull();
  });

  it("แตะช่องถัดจากช่วงที่เลือกในคอร์ตเดียวกัน = ขยายไปข้างหน้า", () => {
    expect(tap({ resourceId: "A", startIndex: 1, slots: 1 }, "A", 2)).toEqual({
      resourceId: "A",
      startIndex: 1,
      slots: 2,
    });
  });

  it("แตะช่องก่อนหน้าช่วงที่เลือก = ขยายไปข้างหลัง", () => {
    expect(tap({ resourceId: "A", startIndex: 2, slots: 1 }, "A", 1)).toEqual({
      resourceId: "A",
      startIndex: 1,
      slots: 2,
    });
  });

  it("ขยายเกินที่จองต่อเนื่องได้สูงสุด 3 ชั่วโมงไม่ได้ ช่วงที่เลือกอยู่เหมือนเดิม", () => {
    const full = { resourceId: "A", startIndex: 0, slots: 3 };
    expect(tap(full, "A", 3)).toEqual(full);
  });

  it("ขยายไปทับช่องที่เต็มไม่ได้ ช่วงที่เลือกอยู่เหมือนเดิม", () => {
    const sel = { resourceId: "B", startIndex: 1, slots: 2 };
    expect(tap(sel, "B", 3)).toEqual(sel);
  });

  it("แตะช่องว่างของคอร์ตอื่น = ย้ายไปเลือกช่องนั้นเพียงช่องเดียว", () => {
    expect(tap({ resourceId: "A", startIndex: 1, slots: 2 }, "B", 2)).toEqual({
      resourceId: "B",
      startIndex: 2,
      slots: 1,
    });
  });

  it("แตะช่องว่างที่ไม่ติดกับช่วงเดิม = ย้ายไปเลือกช่องนั้นเพียงช่องเดียว", () => {
    expect(tap({ resourceId: "A", startIndex: 0, slots: 1 }, "A", 4)).toEqual({
      resourceId: "A",
      startIndex: 4,
      slots: 1,
    });
  });

  it("แตะช่องสุดท้ายของช่วงที่เลือก = ลดลงหนึ่งชั่วโมง", () => {
    expect(tap({ resourceId: "A", startIndex: 1, slots: 3 }, "A", 3)).toEqual({
      resourceId: "A",
      startIndex: 1,
      slots: 2,
    });
  });

  it("แตะช่องแรกของช่วงที่เลือกหลายชั่วโมง = ตัดช่องแรกออก", () => {
    expect(tap({ resourceId: "A", startIndex: 1, slots: 2 }, "A", 1)).toEqual({
      resourceId: "A",
      startIndex: 2,
      slots: 1,
    });
  });

  it("แตะช่องกลางของช่วงที่เลือก = เหลือเฉพาะส่วนก่อนหน้าช่องนั้น", () => {
    expect(tap({ resourceId: "A", startIndex: 0, slots: 3 }, "A", 1)).toEqual({
      resourceId: "A",
      startIndex: 0,
      slots: 1,
    });
  });

  it("แตะช่องเดียวที่เลือกอยู่ซ้ำ = ยกเลิกการเลือก", () => {
    expect(tap({ resourceId: "A", startIndex: 2, slots: 1 }, "A", 2)).toBeNull();
  });

  it("แตะช่องที่เต็มของคอร์ตอื่นตอนมีช่วงที่เลือกอยู่ ไม่เปลี่ยนอะไร", () => {
    const sel = { resourceId: "A", startIndex: 1, slots: 1 };
    expect(tap(sel, "B", 0)).toEqual(sel);
  });
});
