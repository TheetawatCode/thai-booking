import { describe, expect, it } from "vitest";

import { maskEmail, maskLineUserId } from "./mask";

describe("maskEmail", () => {
  it("เหลือตัวแรกของชื่อและโดเมนเต็ม", () => {
    expect(maskEmail("somchai@example.com")).toBe("s***@example.com");
  });

  it("ชื่อตัวเดียวก็ไม่เปิดเผยทั้งหมด", () => {
    expect(maskEmail("a@example.com")).toBe("*@example.com");
  });

  it("ค่าที่ไม่ใช่อีเมลถูกซ่อนทั้งหมด", () => {
    expect(maskEmail("not-an-email")).toBe("***");
  });
});

describe("maskLineUserId", () => {
  it("เหลือแค่ 4 ตัวท้าย", () => {
    expect(maskLineUserId("U4af4980629aaaabbbbccccdddd1234")).toBe("U…1234");
  });

  it("ค่าที่สั้นเกินถูกซ่อนทั้งหมด", () => {
    expect(maskLineUserId("U12")).toBe("***");
  });
});
