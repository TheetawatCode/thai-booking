import { describe, expect, it } from "vitest";
import { createFakeClock } from "./clock";

describe("Clock จำลอง", () => {
  it("คืนเวลาที่ตั้งไว้ทุกครั้งที่เรียก ไม่เดินเอง", () => {
    const clock = createFakeClock("2026-12-10T02:00:00Z");
    expect(clock.now().toISOString()).toBe("2026-12-10T02:00:00.000Z");
    expect(clock.now().toISOString()).toBe("2026-12-10T02:00:00.000Z");
  });

  it("เลื่อนเวลาไปข้างหน้าตามจำนวนนาทีที่สั่ง", () => {
    const clock = createFakeClock("2026-12-10T02:00:00Z");
    clock.advanceMinutes(90);
    expect(clock.now().toISOString()).toBe("2026-12-10T03:30:00.000Z");
  });

  it("ตั้งเวลาใหม่ได้โดยตรง", () => {
    const clock = createFakeClock("2026-12-10T02:00:00Z");
    clock.set("2027-01-01T00:00:00Z");
    expect(clock.now().toISOString()).toBe("2027-01-01T00:00:00.000Z");
  });

  it("แก้ค่าที่ now() คืนมาแล้ว ไม่กระทบเวลาของนาฬิกา", () => {
    const clock = createFakeClock("2026-12-10T02:00:00Z");
    clock.now().setUTCFullYear(1999);
    expect(clock.now().toISOString()).toBe("2026-12-10T02:00:00.000Z");
  });

  it("รับค่าเริ่มต้นเป็น Date ได้ และไม่ผูกกับ Date ต้นฉบับ", () => {
    const source = new Date("2026-12-10T02:00:00Z");
    const clock = createFakeClock(source);
    source.setUTCFullYear(1999);
    expect(clock.now().toISOString()).toBe("2026-12-10T02:00:00.000Z");
  });

  it("ปฏิเสธเวลาที่อ่านไม่ได้ แทนที่จะคืน Invalid Date", () => {
    expect(() => createFakeClock("ไม่ใช่วันที่")).toThrow(RangeError);
  });
});
