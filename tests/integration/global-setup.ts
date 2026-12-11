import { execFileSync } from "node:child_process";

import { getTestDatabaseUrl } from "./test-database-url";

/** apply migration ทั้งหมดลงฐานข้อมูลเทสต์ก่อนเริ่มรัน */
export default function setup() {
  const url = getTestDatabaseUrl();
  execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: url },
  });
}
