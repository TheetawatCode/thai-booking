import { execFileSync } from "node:child_process";

/**
 * เตรียมข้อมูลร้านรอบ 1 ในฐานข้อมูลที่แอปใช้ (seed รันซ้ำได้) ทั้งในเครื่องและบน CI
 * เรียกผ่าน `pnpm db:seed` เพราะ Playwright โหลด TS แบบ CommonJS แต่ Prisma client เป็น ESM
 */
export default function globalSetup() {
  execFileSync("pnpm", ["db:seed"], { stdio: "inherit" });
}
