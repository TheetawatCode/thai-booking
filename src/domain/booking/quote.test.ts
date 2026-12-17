import { describe, expect, it } from "vitest";

import { bookingQuote } from "./quote";

const GROOM = { durationMin: 60, priceSatang: 45_000, mode: "FIXED" as const };
const COURT = {
  durationMin: 60,
  priceSatang: 18_000,
  mode: "MULTI_SLOT" as const,
  slotStepMin: 60,
};

describe("bookingQuote", () => {
  it("กรูมมิ่งไซส์ L (+60 นาที, +450 บาท) = 120 นาที 900 บาท", () => {
    expect(bookingQuote(GROOM, [{ extraDurationMin: 60, priceDeltaSatang: 45_000 }])).toEqual({
      durationMin: 120,
      totalPriceSatang: 90_000,
    });
  });

  it("ไม่เลือกตัวเลือก = ระยะเวลาและราคาฐาน", () => {
    expect(bookingQuote(GROOM, [])).toEqual({ durationMin: 60, totalPriceSatang: 45_000 });
  });

  it("เช่าคอร์ต 2 ชั่วโมง = 120 นาที 360 บาท (ราคาคูณจำนวนช่วง)", () => {
    expect(bookingQuote(COURT, [], 2)).toEqual({ durationMin: 120, totalPriceSatang: 36_000 });
  });

  it("เช่าคอร์ต 3 ชั่วโมงต่อช่วงตาม slotStepMin ที่ไม่เท่า durationMin", () => {
    expect(bookingQuote({ ...COURT, durationMin: 90, slotStepMin: 60 }, [], 3)).toEqual({
      durationMin: 210,
      totalPriceSatang: 54_000,
    });
  });

  it("MULTI_SLOT ที่ไม่ตั้ง slotStepMin ใช้ durationMin เป็นความยาวต่อช่วง", () => {
    const noStep = { durationMin: 60, priceSatang: 18_000, mode: "MULTI_SLOT" as const };
    expect(bookingQuote(noStep, [], 2).durationMin).toBe(120);
  });

  it("บริการที่ไม่แสดงราคาได้ราคา null แต่ยังคิดระยะเวลา", () => {
    expect(
      bookingQuote({ ...GROOM, priceSatang: null }, [
        { extraDurationMin: 30, priceDeltaSatang: 0 },
      ]),
    ).toEqual({ durationMin: 90, totalPriceSatang: null });
  });

  it("บริการแบบ FIXED จองหลายช่วงไม่ได้", () => {
    expect(() => bookingQuote(GROOM, [], 2)).toThrow(RangeError);
  });

  it("จำนวนช่วงต้องเป็นจำนวนเต็มตั้งแต่ 1", () => {
    expect(() => bookingQuote(COURT, [], 0)).toThrow(RangeError);
    expect(() => bookingQuote(COURT, [], 1.5)).toThrow(RangeError);
  });
});
