import { describe, expect, it } from "vitest";

import { createFakeClock } from "@/domain/time";

import { createRateLimiter } from "./rate-limit";

const START = "2027-01-10T03:00:00Z";

function limiter(max = 3, windowMs = 60_000) {
  const clock = createFakeClock(START);
  return { clock, limiter: createRateLimiter({ clock, max, windowMs }) };
}

describe("rate limiter แบบหน้าต่างเวลาคงที่", () => {
  it("ผ่านได้ไม่เกินเพดานในหน้าต่างเดียวกัน และคำขอที่เกินถูกปฏิเสธ", () => {
    const { limiter: l } = limiter(3);
    expect([1, 2, 3].map(() => l.check("ip-a").ok)).toEqual([true, true, true]);
    expect(l.check("ip-a").ok).toBe(false);
    expect(l.check("ip-a").ok).toBe(false);
  });

  it("บอกจำนวนที่เหลือ และเวลารอเป็นวินาทีที่ปัดขึ้น", () => {
    const { clock, limiter: l } = limiter(2, 60_000);
    expect(l.check("k")).toEqual({ ok: true, remaining: 1 });
    clock.advanceMinutes(0.5); // ผ่านไป 30 วินาที
    expect(l.check("k")).toEqual({ ok: true, remaining: 0 });
    expect(l.check("k")).toEqual({ ok: false, retryAfterSec: 30 });
    clock.set(new Date(new Date(START).getTime() + 59_001));
    expect(l.check("k")).toEqual({ ok: false, retryAfterSec: 1 });
  });

  it("เริ่มหน้าต่างใหม่เมื่อครบเวลาพอดี (ขอบ [start, start+window))", () => {
    const { clock, limiter: l } = limiter(1, 60_000);
    expect(l.check("k").ok).toBe(true);
    clock.set(new Date(new Date(START).getTime() + 59_999));
    expect(l.check("k").ok).toBe(false);
    clock.set(new Date(new Date(START).getTime() + 60_000));
    expect(l.check("k").ok).toBe(true);
  });

  it("แต่ละ key (IP) นับแยกกัน", () => {
    const { limiter: l } = limiter(1);
    expect(l.check("ip-a").ok).toBe(true);
    expect(l.check("ip-a").ok).toBe(false);
    expect(l.check("ip-b").ok).toBe(true);
  });

  it("คำขอที่ถูกปฏิเสธไม่ต่ออายุหน้าต่าง", () => {
    const { clock, limiter: l } = limiter(1, 60_000);
    l.check("k");
    clock.advanceMinutes(0.9);
    expect(l.check("k").ok).toBe(false);
    clock.advanceMinutes(0.2); // รวม 66 วินาที เลยหน้าต่างแรกแล้ว
    expect(l.check("k").ok).toBe(true);
  });

  it("ล้าง key ที่หมดหน้าต่างแล้วเพื่อไม่ให้หน่วยความจำโตไม่หยุด", () => {
    const { clock, limiter: l } = limiter(5, 60_000);
    for (let i = 0; i < 50; i++) l.check(`ip-${i}`);
    expect(l.size()).toBe(50);
    clock.advanceMinutes(2);
    l.check("ip-new");
    expect(l.size()).toBe(1);
  });

  it("ตั้งเพดานหรือหน้าต่างไม่ถูกต้องแล้วโยน RangeError", () => {
    const clock = createFakeClock(START);
    expect(() => createRateLimiter({ clock, max: 0, windowMs: 1000 })).toThrow(RangeError);
    expect(() => createRateLimiter({ clock, max: 1, windowMs: 0 })).toThrow(RangeError);
  });
});
