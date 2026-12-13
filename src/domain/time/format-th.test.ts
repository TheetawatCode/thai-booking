import { describe, expect, it } from "vitest";
import { THAI_WEEKDAY_SHORT, formatThaiDate, formatThaiTime } from "./format-th";

describe("ชื่อวันแบบย่อ", () => {
  it("เรียงตั้งแต่อาทิตย์ (0) ถึงเสาร์ (6) ตามตารางของเราเอง", () => {
    expect(THAI_WEEKDAY_SHORT).toEqual(["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."]);
  });
});

describe("แสดงวันเป็น พ.ศ.", () => {
  it("พฤหัสบดี 10 ธ.ค. 2026 แสดงเป็น พฤ. 10 ธ.ค. 2569", () => {
    expect(formatThaiDate(new Date("2026-12-10T02:00:00Z"))).toBe("พฤ. 10 ธ.ค. 2569");
  });

  it("ครบทั้ง 7 วันในสัปดาห์ ได้ชื่อวันย่อตรงตามตาราง", () => {
    const expected = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];
    // 13 ธ.ค. 2026 เป็นวันอาทิตย์
    expected.forEach((name, i) => {
      const instant = new Date(Date.UTC(2026, 11, 13 + i, 5, 0, 0));
      expect(formatThaiDate(instant).startsWith(`${name} `)).toBe(true);
    });
  });

  it("23:30 UTC แสดงเป็นวันถัดไปตามเวลาไทย ทั้งชื่อวันและวันที่", () => {
    expect(formatThaiDate(new Date("2026-12-10T23:30:00Z"))).toBe("ศ. 11 ธ.ค. 2569");
  });

  it("ข้ามปี 31 ธ.ค. 2026 เป็น 1 ม.ค. 2570", () => {
    expect(formatThaiDate(new Date("2026-12-31T16:59:00Z"))).toBe("พฤ. 31 ธ.ค. 2569");
    expect(formatThaiDate(new Date("2026-12-31T17:00:00Z"))).toBe("ศ. 1 ม.ค. 2570");
  });

  it("แปลง ค.ศ. เป็น พ.ศ. โดยบวก 543", () => {
    expect(formatThaiDate(new Date("2000-01-01T05:00:00Z"))).toContain("2543");
  });

  it("ปิดชื่อวันได้เมื่อไม่ต้องการ", () => {
    expect(formatThaiDate(new Date("2026-12-10T02:00:00Z"), { weekday: false })).toBe(
      "10 ธ.ค. 2569",
    );
  });

  it("ชื่อวันไม่ขึ้นกับเวอร์ชัน ICU (ไม่ได้ 'พฤหัส')", () => {
    expect(formatThaiDate(new Date("2026-12-10T02:00:00Z"))).not.toContain("พฤหัส");
  });
});

describe("แสดงเวลา", () => {
  it("แสดงเวลาไทยแบบ 24 ชั่วโมง HH:mm", () => {
    expect(formatThaiTime(new Date("2026-12-10T03:00:00Z"))).toBe("10:00");
    expect(formatThaiTime(new Date("2026-12-10T17:05:00Z"))).toBe("00:05");
  });
});
