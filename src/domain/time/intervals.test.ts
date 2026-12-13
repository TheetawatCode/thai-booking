import { describe, expect, it } from "vitest";
import { intersect, mergeIntervals, overlaps, subtract, type Interval } from "./intervals";

const at = (hhmm: string): Date => new Date(`2026-12-10T${hhmm}:00Z`);
const iv = (a: string, b: string): Interval => ({ start: at(a), end: at(b) });
const show = (list: Interval[]) =>
  list.map((x) => `${x.start.toISOString().slice(11, 16)}-${x.end.toISOString().slice(11, 16)}`);

describe("overlaps ช่วงเวลาแบบ [start, end)", () => {
  it("นัดที่จบ 11:00 ไม่ชนกับนัดที่เริ่ม 11:00", () => {
    expect(overlaps(iv("10:00", "11:00"), iv("11:00", "12:00"))).toBe(false);
    expect(overlaps(iv("11:00", "12:00"), iv("10:00", "11:00"))).toBe(false);
  });

  it("เหลื่อมกันแม้เพียงนาทีเดียวถือว่าชน", () => {
    expect(overlaps(iv("10:00", "11:01"), iv("11:00", "12:00"))).toBe(true);
  });

  it("ช่วงที่อยู่ข้างในอีกช่วงถือว่าชน ไม่ว่าลำดับ", () => {
    expect(overlaps(iv("10:00", "14:00"), iv("11:00", "12:00"))).toBe(true);
    expect(overlaps(iv("11:00", "12:00"), iv("10:00", "14:00"))).toBe(true);
  });

  it("ช่วงที่เหมือนกันทุกประการชนกัน", () => {
    expect(overlaps(iv("10:00", "11:00"), iv("10:00", "11:00"))).toBe(true);
  });

  it("ช่วงที่ห่างกันไม่ชน", () => {
    expect(overlaps(iv("08:00", "09:00"), iv("10:00", "11:00"))).toBe(false);
  });
});

describe("mergeIntervals", () => {
  it("รวมช่วงที่เหลื่อมและช่วงที่ต่อกันพอดี เรียงตามเวลา", () => {
    const out = mergeIntervals([iv("13:00", "14:00"), iv("10:00", "11:00"), iv("11:00", "12:00")]);
    expect(show(out)).toEqual(["10:00-12:00", "13:00-14:00"]);
  });

  it("ทิ้งช่วงที่ว่างเปล่าและไม่แก้ลิสต์ต้นฉบับ", () => {
    const input = [iv("10:00", "10:00"), iv("09:00", "10:00")];
    expect(show(mergeIntervals(input))).toEqual(["09:00-10:00"]);
    expect(show(input)).toEqual(["10:00-10:00", "09:00-10:00"]);
  });

  it("รวมช่วงที่ซ้อนอยู่ข้างในช่วงใหญ่", () => {
    expect(show(mergeIntervals([iv("10:00", "14:00"), iv("11:00", "12:00")]))).toEqual([
      "10:00-14:00",
    ]);
  });
});

describe("intersect", () => {
  it("หาส่วนที่ซ้อนกันของสองชุด", () => {
    const out = intersect([iv("09:00", "13:00"), iv("14:00", "18:00")], [iv("12:00", "15:00")]);
    expect(show(out)).toEqual(["12:00-13:00", "14:00-15:00"]);
  });

  it("ช่วงที่แค่ต่อกันพอดีไม่มีส่วนซ้อน", () => {
    expect(intersect([iv("09:00", "10:00")], [iv("10:00", "11:00")])).toEqual([]);
  });

  it("ชุดว่างให้ผลว่าง", () => {
    expect(intersect([], [iv("09:00", "10:00")])).toEqual([]);
  });
});

describe("subtract", () => {
  it("ตัดช่วงพักตรงกลางทำให้เหลือสองท่อน", () => {
    expect(show(subtract([iv("09:00", "18:00")], [iv("12:00", "13:00")]))).toEqual([
      "09:00-12:00",
      "13:00-18:00",
    ]);
  });

  it("ตัดครึ่งวันออกจากต้นหรือท้ายช่วง", () => {
    expect(show(subtract([iv("09:00", "18:00")], [iv("08:00", "12:00")]))).toEqual(["12:00-18:00"]);
    expect(show(subtract([iv("09:00", "18:00")], [iv("15:00", "20:00")]))).toEqual(["09:00-15:00"]);
  });

  it("ตัดทั้งช่วงจนไม่เหลือ", () => {
    expect(subtract([iv("09:00", "18:00")], [iv("00:00", "23:00")])).toEqual([]);
  });

  it("ช่วงที่ตัดออกแค่แตะขอบ ไม่ทำให้ช่วงเดิมเปลี่ยน", () => {
    expect(show(subtract([iv("09:00", "18:00")], [iv("18:00", "20:00")]))).toEqual(["09:00-18:00"]);
  });

  it("ตัดหลายช่วงซ้อนกันได้ถูกต้อง", () => {
    const out = subtract([iv("09:00", "18:00")], [iv("10:00", "11:00"), iv("10:30", "12:00")]);
    expect(show(out)).toEqual(["09:00-10:00", "12:00-18:00"]);
  });
});
