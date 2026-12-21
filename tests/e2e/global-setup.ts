import { execFileSync } from "node:child_process";

import { cleanupE2eData } from "./helpers/db";

/**
 * เตรียมข้อมูลร้านรอบ 1 ในฐานข้อมูลที่แอปใช้ (seed รันซ้ำได้) ทั้งในเครื่องและบน CI
 * เรียกผ่าน `pnpm db:seed` เพราะ Playwright โหลด TS แบบ CommonJS แต่ Prisma client เป็น ESM
 * แล้วล้างนัดที่ E2E รอบก่อนสร้างไว้ ทุกรอบจึงเริ่มจากสถานะเดียวกัน รันซ้ำกี่รอบก็ผ่าน
 */
export default function globalSetup() {
  execFileSync("pnpm", ["db:seed"], { stdio: "inherit" });
  cleanupE2eData();
}
