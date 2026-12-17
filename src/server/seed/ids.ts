import { createHash } from "node:crypto";

/** namespace คงที่ของโปรเจกต์ (สุ่มครั้งเดียวแล้วเก็บไว้ ห้ามเปลี่ยน ไม่งั้น id ของแถว seed ทุกแถวเปลี่ยน) */
const NAMESPACE = "6f1d3c52-4b0e-4a7d-9d8e-2c5f7a9b1e30";

/** UUID v5 จากคีย์ธรรมชาติ ทำให้ seed รันซ้ำแล้ว upsert แถวเดิมได้โดยไม่ต้องมี unique constraint เพิ่ม */
export function deterministicUuid(key: string): string {
  const hash = createHash("sha1")
    .update(Buffer.from(NAMESPACE.replaceAll("-", ""), "hex"))
    .update(key, "utf8")
    .digest();
  hash[6] = (hash[6]! & 0x0f) | 0x50;
  hash[8] = (hash[8]! & 0x3f) | 0x80;
  const hex = hash.subarray(0, 16).toString("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}
