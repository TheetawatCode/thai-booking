import { createHash, createHmac, timingSafeEqual } from "node:crypto";

import { getServerEnv } from "../env";

/**
 * manage token (Spec §8, docs/DECISIONS.md 2569-12-15): HMAC-SHA256(MANAGE_TOKEN_SECRET, bookingId)
 * แบบ base64url 43 ตัวอักษร ฐานข้อมูลเก็บเฉพาะ sha256 ของ token ส่วน dispatcher คำนวณ token ใหม่
 * จาก bookingId ตอนส่งข้อความ จึงไม่ต้องเก็บ token ไว้ที่ใด ห้าม log token
 */
export function deriveManageToken(
  bookingId: string,
  secret: string = getServerEnv().MANAGE_TOKEN_SECRET,
): string {
  return createHmac("sha256", secret).update(`manage-token:v1:${bookingId}`).digest("base64url");
}

/** token เป็นของนัดนี้จริงหรือไม่ (เทียบแบบ constant-time) */
export function verifyManageToken(token: string, bookingId: string): boolean {
  const expected = Buffer.from(deriveManageToken(bookingId));
  const given = Buffer.from(token);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** ค่าที่เก็บในฐานข้อมูล: sha256 (hex) ของ token */
export function hashManageToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** token ใช้ได้ถึง 7 วันหลังนัดจบ (รวมขอบ) */
export const MANAGE_TOKEN_TTL_AFTER_END_MS = 7 * 24 * 60 * 60_000;
