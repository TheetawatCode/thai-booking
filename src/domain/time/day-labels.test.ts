import { describe, expect, it } from "vitest";

import { dateRange, formatDayChip, formatEarliest } from "./day-labels";
import { instantAt } from "./tz";

describe("dateRange", () => {
  it("ได้วันต่อเนื่อง 14 วันตั้งแต่วันแรก ข้ามเดือนและปีได้", () => {
    const days = dateRange("2026-12-25", 14);
    expect(days).toHaveLength(14);
    expect(days[0]).toBe("2026-12-25");
    expect(days[7]).toBe("2027-01-01");
    expect(days[13]).toBe("2027-01-07");
  });
});

describe("formatDayChip", () => {
  it("วันนี้ และพรุ่งนี้ ใช้คำเต็ม", () => {
    expect(formatDayChip("2026-12-17", "2026-12-17")).toBe("วันนี้");
    expect(formatDayChip("2026-12-18", "2026-12-17")).toBe("พรุ่งนี้");
  });

  it("วันอื่นแสดงชื่อวันย่อกับเลขวันที่ เช่น ส. 19", () => {
    expect(formatDayChip("2026-12-19", "2026-12-17")).toBe("ส. 19");
    expect(formatDayChip("2027-01-01", "2026-12-17")).toBe("ศ. 1");
  });

  it("พรุ่งนี้ข้ามปีก็ยังเป็น พรุ่งนี้", () => {
    expect(formatDayChip("2027-01-01", "2026-12-31")).toBe("พรุ่งนี้");
  });
});

describe("formatEarliest: เวลาว่างเร็วสุดของ resource", () => {
  const now = instantAt("2026-12-17", "09:00");

  it("วันนี้แสดงแค่เวลา", () => {
    expect(formatEarliest(instantAt("2026-12-17", "14:30"), now)).toBe("14:30");
  });

  it("พรุ่งนี้แสดงคำว่า พรุ่งนี้ ตามด้วยเวลา", () => {
    expect(formatEarliest(instantAt("2026-12-18", "10:00"), now)).toBe("พรุ่งนี้ 10:00");
  });

  it("วันถัดไปอีกแสดงชื่อวันย่อ วันที่ และเดือน", () => {
    expect(formatEarliest(instantAt("2026-12-19", "16:00"), now)).toBe("ส. 19 ธ.ค. 16:00");
  });

  it("23:30 UTC ของวันก่อนหน้าคือเช้าวันถัดไปตามเวลาไทย", () => {
    const lateUtc = new Date("2026-12-17T23:30:00Z"); // 06:30 วันที่ 18 ของไทย
    expect(formatEarliest(instantAt("2026-12-18", "10:00"), lateUtc)).toBe("10:00");
  });
});
