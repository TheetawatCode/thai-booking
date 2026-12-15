import { createHash, randomBytes } from "node:crypto";

/** manage token: สุ่ม 32 ไบต์ base64url (Spec §8) ส่งให้ลูกค้าเท่านั้น ห้ามเก็บและห้าม log */
export function generateManageToken(): string {
  return randomBytes(32).toString("base64url");
}

/** ค่าที่เก็บในฐานข้อมูล: sha256 (hex) ของ token */
export function hashManageToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** token ใช้ได้ถึง 7 วันหลังนัดจบ (รวมขอบ) */
export const MANAGE_TOKEN_TTL_AFTER_END_MS = 7 * 24 * 60 * 60_000;
