import { createLimiters } from "@/server/http/limits";
import type { HttpDeps } from "@/server/http/deps";
import type { PrismaClient } from "@/generated/prisma/client";
import type { FakeClock } from "@/domain/time";

/** deps ของ handler ที่ใช้นาฬิกาจำลองและ rate limiter ใหม่ (ไม่ใช้ singleton ร่วมกับเทสต์อื่น) */
export function httpDeps(
  prisma: PrismaClient,
  clock: FakeClock,
  extra: Partial<HttpDeps> = {},
): HttpDeps & { clock: FakeClock } {
  return { prisma, limiters: createLimiters(clock), lineMode: "mock", ...extra, clock };
}

export function jsonRequest(
  url: string,
  body: unknown,
  headers: Record<string, string> = {},
): Request {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

export const ipHeader = (ip: string) => ({ "x-forwarded-for": ip });
