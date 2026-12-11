import { describe, expect, it } from "vitest";

// เทสต์ตัวอย่างของชั้น unit: ยืนยันว่า Node ที่ใช้รันมี ICU เต็ม
// ซึ่งจำเป็นต่อการแสดงวันที่เป็น พ.ศ. ในเขตเวลา Asia/Bangkok
describe("สภาพแวดล้อมสำหรับตรรกะเวลา", () => {
  it("แสดงวันเป็น พ.ศ. ในเขตเวลา Asia/Bangkok ได้", () => {
    const instant = new Date("2026-12-10T02:00:00Z");
    const text = new Intl.DateTimeFormat("th-TH-u-ca-buddhist", {
      timeZone: "Asia/Bangkok",
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(instant);
    // ไม่ตรวจชื่อวันแบบย่อ เพราะข้อความขึ้นกับเวอร์ชัน ICU ของ Node
    expect(text).toBe("10 ธ.ค. 2569");
  });

  it("เวลา 23:30 UTC เป็นวันถัดไปแล้วในเวลาไทย", () => {
    const instant = new Date("2026-12-10T23:30:00Z");
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(instant);
    expect(day).toBe("2026-12-11");
  });
});
