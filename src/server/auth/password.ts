import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

const KEY_LENGTH = 32;
const SALT_LENGTH = 16;

/** รูปแบบ `scrypt$<salt base64url>$<hash base64url>` (ใช้ node:crypto ไม่เพิ่ม dependency) */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH);
  const hash = await scryptAsync(password, salt, KEY_LENGTH);
  return `scrypt$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}

/** ตรวจรหัสผ่านแบบเวลาคงที่ รูปแบบ hash ที่ไม่รู้จักถือว่าไม่ผ่าน (ไม่ throw) */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, saltText, hashText, ...rest] = stored.split("$");
  if (scheme !== "scrypt" || !saltText || !hashText || rest.length > 0) return false;
  const expected = Buffer.from(hashText, "base64url");
  if (expected.length !== KEY_LENGTH) return false;
  const actual = await scryptAsync(password, Buffer.from(saltText, "base64url"), KEY_LENGTH);
  return timingSafeEqual(actual, expected);
}
