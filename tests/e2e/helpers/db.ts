import { execFileSync } from "node:child_process";

/**
 * เรียก scripts/e2e-db.ts (ดูคำอธิบายในไฟล์นั้น) ผ่าน tsx
 * Playwright โหลด TS แบบ CommonJS แต่ Prisma client เป็น ESM จึงเข้าฐานข้อมูลโดยตรงจากเทสต์ไม่ได้
 */
function run(args: string[]): string {
  return execFileSync("pnpm", ["exec", "tsx", "scripts/e2e-db.ts", ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
}

export function cleanupE2eData(): void {
  run(["cleanup"]);
}

export interface CreatedBooking {
  token: string;
  bookingId: string;
  startsAt: string;
}

/** สร้างนัดตรงๆ ในฐานข้อมูล: `days:N` ล่วงหน้า N วัน หรือ `minutes:M` ล่วงหน้า M นาที (เคสเลย cutoff) */
export function createBookingInDb(slug: string, when: `days:${number}` | `minutes:${number}`) {
  return JSON.parse(run(["create", slug, when])) as CreatedBooking;
}

export interface Inspected {
  booking: {
    status: string;
    startsAt: string;
    rescheduleCount: number;
    version: number;
    contactLineUserId: string | null;
    customerNote: string | null;
  };
  jobs: { template: string; channel: string; status: string; sendAt: string }[];
}

export function inspectBooking(token: string): Inspected {
  return JSON.parse(run(["inspect", token])) as Inspected;
}

export const tokenFromUrl = (url: string): string => {
  const m = /\/manage\/([A-Za-z0-9_-]{43})/.exec(url);
  if (!m?.[1]) throw new Error("ไม่พบ manage token ใน URL");
  return m[1];
};
