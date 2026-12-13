import { describe, expect, it } from "vitest";
import { addDays, bangkokDateKey, hmToMinutes, instantAt, startOfDay, weekdayOf } from "./tz";

describe("วันที่ตามเขตเวลาไทย", () => {
  it("23:30 UTC ของวันก่อนหน้าคือ 06:30 ของวันถัดไปในไทย", () => {
    expect(bangkokDateKey(new Date("2026-12-10T23:30:00Z"))).toBe("2026-12-11");
  });

  it("16:59 UTC ยังเป็นวันเดิม แต่ 17:00 UTC เป็นเที่ยงคืนของวันถัดไป", () => {
    expect(bangkokDateKey(new Date("2026-12-10T16:59:59Z"))).toBe("2026-12-10");
    expect(bangkokDateKey(new Date("2026-12-10T17:00:00Z"))).toBe("2026-12-11");
  });

  it("ข้ามปี 31 ธ.ค. ไป 1 ม.ค. ได้ถูกต้อง", () => {
    expect(bangkokDateKey(new Date("2026-12-31T17:00:00Z"))).toBe("2027-01-01");
  });
});

describe("แปลงเวลาท้องถิ่นเป็นช่วงเวลา UTC", () => {
  it("10:00 เวลาไทยคือ 03:00 UTC", () => {
    expect(instantAt("2026-12-10", "10:00").toISOString()).toBe("2026-12-10T03:00:00.000Z");
  });

  it("00:00 เวลาไทยคือ 17:00 UTC ของวันก่อนหน้า", () => {
    expect(startOfDay("2026-12-10").toISOString()).toBe("2026-12-09T17:00:00.000Z");
  });

  it("เที่ยงคืนของวันที่ 1 ม.ค. ข้ามปีได้ถูกต้อง", () => {
    expect(startOfDay("2027-01-01").toISOString()).toBe("2026-12-31T17:00:00.000Z");
  });

  it("วันที่ 29 ก.พ. ของปีอธิกสุรทินมีอยู่จริง", () => {
    expect(instantAt("2028-02-29", "08:30").toISOString()).toBe("2028-02-29T01:30:00.000Z");
  });

  it("ปฏิเสธวันที่ที่ไม่มีในปฏิทิน เช่น 29 ก.พ. ของปีปกติ", () => {
    expect(() => instantAt("2027-02-29", "10:00")).toThrow(RangeError);
  });

  it("ปฏิเสธรูปแบบวันที่และเวลาที่ผิด", () => {
    expect(() => instantAt("10/12/2026", "10:00")).toThrow(RangeError);
    expect(() => instantAt("2026-12-10", "25:00")).toThrow(RangeError);
    expect(() => instantAt("2026-12-10", "10:60")).toThrow(RangeError);
    expect(() => instantAt("2026-12-10", "9:00")).toThrow(RangeError);
  });

  it("รองรับเขตเวลาอื่นที่ร้านตั้งไว้", () => {
    expect(instantAt("2026-12-10", "10:00", "UTC").toISOString()).toBe("2026-12-10T10:00:00.000Z");
  });
});

describe("คำนวณบนปฏิทิน", () => {
  it("บวกวันข้ามสิ้นเดือนและสิ้นปี", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });

  it("ลบวันย้อนข้ามปีได้", () => {
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
  });

  it("หาวันในสัปดาห์โดยให้ 0 = อาทิตย์", () => {
    expect(weekdayOf("2026-12-10")).toBe(4); // พฤหัสบดี
    expect(weekdayOf("2026-12-13")).toBe(0); // อาทิตย์
    expect(weekdayOf("2026-12-12")).toBe(6); // เสาร์
  });

  it("แปลง HH:mm เป็นจำนวนนาทีนับจากเที่ยงคืน", () => {
    expect(hmToMinutes("00:00")).toBe(0);
    expect(hmToMinutes("10:30")).toBe(630);
    expect(hmToMinutes("23:59")).toBe(1439);
  });
});
