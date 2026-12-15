/** manage token แบบ HMAC (docs/DECISIONS.md 2569-12-15) */
import { describe, expect, it } from "vitest";

import { deriveManageToken, hashManageToken, verifyManageToken } from "@/server/booking";

const ID_A = "11111111-1111-4111-8111-111111111111";
const ID_B = "22222222-2222-4222-8222-222222222222";
const SECRET = "test-secret-test-secret-test-secret!";

describe("deriveManageToken", () => {
  it("เป็น base64url 43 ตัวอักษร (32 ไบต์) เหมือนรูปแบบเดิม", () => {
    const token = deriveManageToken(ID_A, SECRET);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(token, "base64url")).toHaveLength(32);
  });

  it("นัดเดียวกันได้ token เดิมทุกครั้ง จึงสร้างลิงก์ใหม่ตอนส่งข้อความได้โดยไม่ต้องเก็บ token", () => {
    expect(deriveManageToken(ID_A, SECRET)).toBe(deriveManageToken(ID_A, SECRET));
  });

  it("นัดต่างกันหรือ secret ต่างกันได้ token ต่างกัน", () => {
    expect(deriveManageToken(ID_A, SECRET)).not.toBe(deriveManageToken(ID_B, SECRET));
    expect(deriveManageToken(ID_A, SECRET)).not.toBe(deriveManageToken(ID_A, `${SECRET}x`));
  });

  it("ค่าเริ่มต้นใช้ MANAGE_TOKEN_SECRET จาก env", () => {
    expect(deriveManageToken(ID_A)).toBe(
      deriveManageToken(ID_A, process.env["MANAGE_TOKEN_SECRET"]),
    );
  });

  it("ฐานข้อมูลเก็บแค่ sha256 ของ token", () => {
    expect(hashManageToken(deriveManageToken(ID_A, SECRET))).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("verifyManageToken", () => {
  it("ยอมรับเฉพาะ token ของนัดนั้น", () => {
    const token = deriveManageToken(ID_A);
    expect(verifyManageToken(token, ID_A)).toBe(true);
    expect(verifyManageToken(token, ID_B)).toBe(false);
  });

  it("token ความยาวไม่ตรงถูกปฏิเสธโดยไม่ throw", () => {
    expect(verifyManageToken("short", ID_A)).toBe(false);
    expect(verifyManageToken("", ID_A)).toBe(false);
  });
});
