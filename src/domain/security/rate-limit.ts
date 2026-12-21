import type { Clock } from "@/domain/time";

export type RateLimitResult =
  { ok: true; remaining: number } | { ok: false; retryAfterSec: number };

export interface RateLimiter {
  check(key: string): RateLimitResult;
  /** จำนวน key ที่ยังเก็บอยู่ (ใช้ในเทสต์) */
  size(): number;
}

/** rate limit แบบหน้าต่างเวลาคงที่ [start, start + windowMs) เก็บในหน่วยความจำ รับ Clock เข้ามา */
export function createRateLimiter(opts: {
  clock: Clock;
  max: number;
  windowMs: number;
}): RateLimiter {
  const { clock, max, windowMs } = opts;
  if (!(max >= 1)) throw new RangeError("max ต้องไม่ต่ำกว่า 1");
  if (!(windowMs > 0)) throw new RangeError("windowMs ต้องมากกว่า 0");
  const hits = new Map<string, { start: number; count: number }>();

  function prune(now: number) {
    for (const [key, h] of hits) if (now - h.start >= windowMs) hits.delete(key);
  }

  return {
    check(key) {
      const now = clock.now().getTime();
      prune(now);
      const h = hits.get(key);
      if (!h) {
        hits.set(key, { start: now, count: 1 });
        return { ok: true, remaining: max - 1 };
      }
      if (h.count >= max) {
        return { ok: false, retryAfterSec: Math.ceil((h.start + windowMs - now) / 1000) };
      }
      h.count += 1;
      return { ok: true, remaining: max - h.count };
    },
    size: () => hits.size,
  };
}
