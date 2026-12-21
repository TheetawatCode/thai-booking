import { describe, expect, it } from "vitest";

import { NOTE_MAX_LENGTH, noteLength, noteTooLongMessage, normalizeNote } from "./note";

describe("หมายเหตุของการจอง", () => {
  it("เพดานคือ 300 ตัวอักษร", () => {
    expect(NOTE_MAX_LENGTH).toBe(300);
  });

  it("นับเป็นตัวอักษร (code point) ไม่ใช่หน่วย UTF-16 เพื่อให้ตรงกับ char_length ของ Postgres", () => {
    expect(noteLength("สวัสดี")).toBe(6);
    expect(noteLength("😀".repeat(3))).toBe(3);
  });

  it("ตัดช่องว่างหัวท้าย และข้อความว่างถือว่าไม่มีหมายเหตุ", () => {
    expect(normalizeNote("  ขอห้องเงียบ  ")).toBe("ขอห้องเงียบ");
    expect(normalizeNote("   ")).toBeNull();
    expect(normalizeNote(undefined)).toBeNull();
  });

  it("ข้อความ error บอกจำนวนปัจจุบัน และจำนวนที่ต้องลด", () => {
    const m = noteTooLongMessage(312);
    expect(m).toContain("300");
    expect(m).toContain("312");
    expect(m).toContain("12");
  });
});
