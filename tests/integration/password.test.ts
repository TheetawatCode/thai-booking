import { describe, expect, it } from "vitest";

import { hashPassword, verifyPassword } from "@/server/auth/password";

describe("hashPassword / verifyPassword", () => {
  it("รหัสที่ถูกผ่าน และรหัสผิดไม่ผ่าน", async () => {
    const hash = await hashPassword("รหัสผ่านทดสอบ");
    expect(await verifyPassword("รหัสผ่านทดสอบ", hash)).toBe(true);
    expect(await verifyPassword("รหัสผ่านทดสอบ ", hash)).toBe(false);
  });

  it("รหัสเดียวกันได้ hash ต่างกันทุกครั้ง (มี salt) และไม่เก็บรหัสเดิม", async () => {
    const a = await hashPassword("same");
    const b = await hashPassword("same");
    expect(a).not.toBe(b);
    expect(a).not.toContain("same");
    expect(a.startsWith("scrypt$")).toBe(true);
  });

  it("hash ที่รูปแบบผิดหรือเป็นอัลกอริทึมอื่นถูกปฏิเสธโดยไม่ throw", async () => {
    expect(await verifyPassword("x", "")).toBe(false);
    expect(await verifyPassword("x", "bcrypt$a$b")).toBe(false);
    expect(await verifyPassword("x", "scrypt$only-salt")).toBe(false);
  });
});
