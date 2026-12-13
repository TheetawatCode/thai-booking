import { describe, expect, it } from "vitest";
import { nearestStarts } from "./nearest";

const t = (iso: string) => new Date(`2027-01-11T${iso}:00+07:00`);
const item = (hm: string) => ({ start: t(hm) });
const hms = (items: { start: Date }[]) =>
  items.map((i) => new Date(i.start.getTime() + 7 * 3_600_000).toISOString().slice(11, 16));

describe("เวลาว่างใกล้เคียงที่เสนอเมื่อได้ SLOT_TAKEN", () => {
  it("เลือก 3 ช่วงที่ใกล้เวลาที่ขอที่สุดทั้งก่อนและหลัง แล้วเรียงตามเวลา", () => {
    const list = ["09:00", "10:00", "11:30", "13:00", "14:00", "18:00"].map(item);
    expect(hms(nearestStarts(list, t("12:00"), 3))).toEqual(["11:30", "13:00", "14:00"]);
  });

  it("ระยะห่างเท่ากันให้ช่วงที่เร็วกว่าได้ก่อน", () => {
    const list = ["11:00", "13:00", "14:00"].map(item);
    expect(hms(nearestStarts(list, t("12:00"), 2))).toEqual(["11:00", "13:00"]);
  });

  it("ไม่เสนอเวลาเดียวกับที่เพิ่งถูกจองไป", () => {
    const list = ["12:00", "12:30", "13:00", "13:30"].map(item);
    expect(hms(nearestStarts(list, t("12:00"), 3))).toEqual(["12:30", "13:00", "13:30"]);
  });

  it("มีเวลาว่างน้อยกว่าที่ขอก็คืนเท่าที่มี", () => {
    expect(hms(nearestStarts([item("15:00")], t("12:00"), 3))).toEqual(["15:00"]);
    expect(nearestStarts([], t("12:00"), 3)).toEqual([]);
  });

  it("ไม่แก้ลำดับของรายการที่ส่งเข้ามา", () => {
    const list = ["14:00", "09:00"].map(item);
    nearestStarts(list, t("12:00"), 3);
    expect(hms(list)).toEqual(["14:00", "09:00"]);
  });
});
