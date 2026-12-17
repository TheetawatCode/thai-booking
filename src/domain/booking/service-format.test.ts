import { describe, expect, it } from "vitest";

import { formatBaht, formatDuration, formatServiceFacts, initialsOf } from "./service-format";

describe("formatBaht", () => {
  it("ราคาเป็นบาทเต็ม คั่นหลักพัน ไม่มีทศนิยม", () => {
    expect(formatBaht(450)).toBe("450 บาท");
    expect(formatBaht(1200)).toBe("1,200 บาท");
    expect(formatBaht(4500)).toBe("4,500 บาท");
  });
});

describe("formatServiceFacts", () => {
  it("บริการแบบ FIXED แสดงระยะเวลาเป็นนาทีและราคาเป็นบาท", () => {
    expect(
      formatServiceFacts({ durationMin: 75, priceBaht: 1500, mode: "FIXED", maxSlots: null }),
    ).toEqual({ duration: "75 นาที", price: "1,500 บาท" });
  });

  it("ไม่มีราคาไม่แสดงราคา", () => {
    expect(
      formatServiceFacts({ durationMin: 30, priceBaht: null, mode: "FIXED", maxSlots: null }),
    ).toEqual({ duration: "30 นาที", price: null });
  });

  it("คอร์ตที่จองต่อเนื่อง 1–3 ชั่วโมง แสดงช่วงชั่วโมงและราคาต่อชั่วโมง", () => {
    expect(
      formatServiceFacts({
        durationMin: 60,
        slotStepMin: 60,
        priceBaht: 180,
        mode: "MULTI_SLOT",
        maxSlots: 3,
      }),
    ).toEqual({ duration: "จองต่อเนื่อง 1–3 ชั่วโมง", price: "180 บาท / ชั่วโมง" });
  });

  it("MULTI_SLOT ที่จองได้ช่วงเดียวแสดงเป็นจำนวนชั่วโมงเดียว", () => {
    expect(
      formatServiceFacts({
        durationMin: 120,
        slotStepMin: 60,
        priceBaht: 300,
        mode: "MULTI_SLOT",
        maxSlots: 1,
      }).duration,
    ).toBe("120 นาที");
  });

  it("MULTI_SLOT ที่ช่วงไม่ลงตัวชั่วโมงแสดงเป็นช่วงนาทีและราคาต่อช่วง", () => {
    expect(
      formatServiceFacts({
        durationMin: 30,
        slotStepMin: 30,
        priceBaht: 100,
        mode: "MULTI_SLOT",
        maxSlots: 4,
      }),
    ).toEqual({ duration: "จองต่อเนื่อง 30–120 นาที", price: "100 บาท / 30 นาที" });
  });

  it("MULTI_SLOT ที่ไม่ตั้ง slotStepMin ใช้ระยะเวลาของบริการเป็นขนาดช่วง", () => {
    expect(
      formatServiceFacts({ durationMin: 60, priceBaht: 180, mode: "MULTI_SLOT", maxSlots: 2 }),
    ).toEqual({ duration: "จองต่อเนื่อง 1–2 ชั่วโมง", price: "180 บาท / ชั่วโมง" });
  });
});

describe("initialsOf", () => {
  it.each([
    ["คุณพลอย", "พ"],
    ["คุณแม็กซ์", "ม"],
    ["คุณจูน", "จ"],
    ["คุณนุ่น", "น"],
    ["คอร์ต 3", "3"],
    ["คอร์ต 12", "12"],
    ["alice", "A"],
    ["", "?"],
    ["คุณ", "?"],
  ])("อักษรย่อของ %j คือ %j", (name, expected) => {
    expect(initialsOf(name)).toBe(expected);
  });
});

describe("formatDuration", () => {
  it("บริการทั่วไปแสดงเป็นนาที แม้ครบชั่วโมง (กรูมมิ่งขนาด L = 120 นาที)", () => {
    expect(formatDuration(120)).toBe("120 นาที");
    expect(formatDuration(45)).toBe("45 นาที");
  });

  it("เช่าเป็นช่วงแสดงเป็นชั่วโมงเมื่อลงตัว และกลับไปใช้นาทีเมื่อไม่ลงตัว", () => {
    expect(formatDuration(60, true)).toBe("1 ชั่วโมง");
    expect(formatDuration(120, true)).toBe("2 ชั่วโมง");
    expect(formatDuration(90, true)).toBe("90 นาที");
    expect(formatDuration(30, true)).toBe("30 นาที");
  });
});
