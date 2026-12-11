import { afterAll, describe, expect, it } from "vitest";

import { createPrismaClient } from "@/server/db";

const prisma = createPrismaClient();

afterAll(async () => {
  await prisma.$disconnect();
});

describe("ฐานข้อมูล Postgres สำหรับเทสต์", () => {
  it("ต่อฐานข้อมูลจริงได้และเป็น Postgres 16 ขึ้นไป", async () => {
    const [row] = await prisma.$queryRaw<[{ version: number }]>`
      SELECT current_setting('server_version_num')::int AS version`;
    expect(row.version).toBeGreaterThanOrEqual(160000);
  });

  it("มีส่วนขยาย btree_gist ให้ใช้สร้าง exclusion constraint ได้", async () => {
    const rows = await prisma.$queryRaw<{ name: string }[]>`
      SELECT name FROM pg_available_extensions WHERE name = 'btree_gist'`;
    expect(rows).toHaveLength(1);
  });

  it("timestamptz เก็บเวลาเป็นจุดเดียวกันไม่ว่าจะส่งเข้าไปด้วยเขตเวลาไหน", async () => {
    // 10 ธ.ค. 2569 09:00 เวลาไทย = 02:00 UTC
    const [row] = await prisma.$queryRaw<[{ at: Date }]>`
      SELECT '2026-12-10T09:00:00+07:00'::timestamptz AS at`;
    expect(row.at.toISOString()).toBe("2026-12-10T02:00:00.000Z");
  });
});
