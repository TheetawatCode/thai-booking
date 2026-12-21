/**
 * rate limit ต่อ IP (Spec §8) เก็บในหน่วยความจำของ instance นั้น (ดู docs/DECISIONS.md M5b)
 * IP มาจาก X-Forwarded-For ตัวแรก (Vercel ตั้งให้เอง) ไม่ log IP
 */
import { createRateLimiter, type RateLimiter } from "@/domain/security";
import type { Clock } from "@/domain/time";
import { systemClock } from "@/server/clock";

export const BOOKING_LIMIT = { max: 10, windowMs: 10 * 60_000 } as const;
export const MANAGE_LIMIT = { max: 60, windowMs: 10 * 60_000 } as const;

export interface Limiters {
  bookings: RateLimiter;
  manage: RateLimiter;
}

export function createLimiters(clock: Clock): Limiters {
  return {
    bookings: createRateLimiter({ clock, ...BOOKING_LIMIT }),
    manage: createRateLimiter({ clock, ...MANAGE_LIMIT }),
  };
}

const globalForLimiters = globalThis as unknown as { limiters?: Limiters };

export function getLimiters(): Limiters {
  globalForLimiters.limiters ??= createLimiters(systemClock);
  return globalForLimiters.limiters;
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip")?.trim() || "unknown";
}

export function rateLimitMessage(retryAfterSec: number): string {
  return `คุณส่งคำขอบ่อยเกินไป กรุณารอประมาณ ${retryAfterSec} วินาทีแล้วลองใหม่อีกครั้ง`;
}

export function tooManyRequests(retryAfterSec: number): Response {
  return Response.json(
    { ok: false, code: "RATE_LIMITED", message: rateLimitMessage(retryAfterSec), retryAfterSec },
    { status: 429, headers: { "retry-after": String(retryAfterSec), "cache-control": "no-store" } },
  );
}

/** คืน Response 429 ถ้า IP นี้เกินเพดาน ไม่เกินคืน null */
export function limit(request: Request, limiter: RateLimiter, scope: string): Response | null {
  const r = limiter.check(`${scope}:${clientIp(request)}`);
  return r.ok ? null : tooManyRequests(r.retryAfterSec);
}

const MANAGE_PAGE = /^\/[^/]+\/manage\//;

/** guard ของหน้าจัดการนัดที่ proxy: เกินเพดานได้ 429 เป็นหน้า HTML ภาษาไทย */
export function guardManagePage(request: Request, limiters: Limiters): Response | null {
  if (!MANAGE_PAGE.test(new URL(request.url).pathname)) return null;
  const r = limiters.manage.check(`manage:${clientIp(request)}`);
  if (r.ok) return null;
  const message = rateLimitMessage(r.retryAfterSec);
  return new Response(
    `<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ส่งคำขอบ่อยเกินไป</title></head><body style="font-family:sans-serif;font-size:1rem;line-height:1.7;padding:1.5rem;max-width:40rem;margin:auto"><h1>ส่งคำขอบ่อยเกินไป</h1><p>${message}</p></body></html>`,
    {
      status: 429,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "retry-after": String(r.retryAfterSec),
        "cache-control": "no-store",
      },
    },
  );
}
