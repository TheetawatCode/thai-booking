import { describe, expect, it } from "vitest";

import { optionSummary, totalPriceSatang } from "./price";

describe("totalPriceSatang", () => {
  it("ไม่มีตัวเลือก = ราคาฐาน", () => {
    expect(totalPriceSatang(45_000, [])).toBe(45_000);
  });

  it("VARIANT คือส่วนต่างจากราคาฐาน: ฐาน 450 + ไซส์ M (+200) = 650 บาท", () => {
    expect(totalPriceSatang(45_000, [{ priceDeltaSatang: 20_000 }])).toBe(65_000);
  });

  it("ไซส์ S (+0) ราคาเท่าฐาน และไซส์ L (+450) = 900 บาท", () => {
    expect(totalPriceSatang(45_000, [{ priceDeltaSatang: 0 }])).toBe(45_000);
    expect(totalPriceSatang(45_000, [{ priceDeltaSatang: 45_000 }])).toBe(90_000);
  });

  it("ฐาน + VARIANT + ADDON รวมกัน", () => {
    expect(
      totalPriceSatang(45_000, [{ priceDeltaSatang: 20_000 }, { priceDeltaSatang: 15_000 }]),
    ).toBe(80_000);
  });

  it("บริการที่ไม่แสดงราคา (null) ได้ null แม้เลือกตัวเลือก", () => {
    expect(totalPriceSatang(null, [{ priceDeltaSatang: 20_000 }])).toBeNull();
  });

  it("ส่วนต่างติดลบ (ส่วนลดของตัวเลือก) หักจากราคาฐานได้ แต่ราคารวมต่ำกว่า 0 ไม่ได้", () => {
    expect(totalPriceSatang(45_000, [{ priceDeltaSatang: -5_000 }])).toBe(40_000);
    expect(() => totalPriceSatang(1_000, [{ priceDeltaSatang: -5_000 }])).toThrow(RangeError);
  });

  it("ราคาที่ไม่ใช่จำนวนเต็มสตางค์ถูกปฏิเสธ", () => {
    expect(() => totalPriceSatang(45_000, [{ priceDeltaSatang: 0.5 }])).toThrow(RangeError);
    expect(() => totalPriceSatang(45_000.5, [])).toThrow(RangeError);
  });
});

describe("optionSummary", () => {
  const base = { durationMin: 60, priceSatang: 45_000 };

  it("ขนาด S/M/L ได้ 60/90/120 นาที และ 450/650/900 บาท", () => {
    const s = { extraDurationMin: 0, priceDeltaSatang: 0 };
    const m = { extraDurationMin: 30, priceDeltaSatang: 20_000 };
    const l = { extraDurationMin: 60, priceDeltaSatang: 45_000 };
    expect(optionSummary(base, s)).toEqual({ durationMin: 60, priceBaht: 450 });
    expect(optionSummary(base, m)).toEqual({ durationMin: 90, priceBaht: 650 });
    expect(optionSummary(base, l)).toEqual({ durationMin: 120, priceBaht: 900 });
  });

  it("บริการที่ไม่มีราคาได้ priceBaht = null", () => {
    expect(
      optionSummary(
        { durationMin: 30, priceSatang: null },
        { extraDurationMin: 0, priceDeltaSatang: 0 },
      ),
    ).toEqual({ durationMin: 30, priceBaht: null });
  });
});
