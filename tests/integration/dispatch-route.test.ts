/**
 * POST /api/jobs/dispatch ต้องมี Authorization: Bearer $CRON_SECRET (Spec §9.2)
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { POST } from "@/app/api/jobs/dispatch/route";
import { createPrismaClient } from "@/server/db";
import { isCronAuthorized } from "@/server/notification";

import { resetDatabase } from "./helpers/fixtures";

const prisma = createPrismaClient();
const SECRET = process.env["CRON_SECRET"]!;

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetDatabase(prisma);
});

function request(authorization?: string) {
  return new Request("http://localhost/api/jobs/dispatch", {
    method: "POST",
    headers: authorization ? { authorization } : {},
  });
}

describe("isCronAuthorized", () => {
  it("รับเฉพาะ Bearer ที่ตรงกับ secret พอดี", () => {
    expect(isCronAuthorized(`Bearer ${SECRET}`, SECRET)).toBe(true);
    expect(isCronAuthorized(null, SECRET)).toBe(false);
    expect(isCronAuthorized("", SECRET)).toBe(false);
    expect(isCronAuthorized(SECRET, SECRET)).toBe(false);
    expect(isCronAuthorized(`Basic ${SECRET}`, SECRET)).toBe(false);
    expect(isCronAuthorized(`Bearer ${SECRET}x`, SECRET)).toBe(false);
    expect(isCronAuthorized(`Bearer ${SECRET.slice(0, -1)}`, SECRET)).toBe(false);
  });
});

describe("POST /api/jobs/dispatch", () => {
  it("ไม่มี Authorization ได้ 401", async () => {
    const res = await POST(request());
    expect(res.status).toBe(401);
  });

  it("secret ผิดได้ 401", async () => {
    const res = await POST(request("Bearer wrong-secret-wrong-secret-wrong-secret"));
    expect(res.status).toBe(401);
  });

  it("secret ถูกได้ 200 พร้อมสรุปจำนวนงาน (ไม่มีข้อมูลส่วนตัว)", async () => {
    const res = await POST(request(`Bearer ${SECRET}`));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ claimed: 0, sent: 0, retried: 0, failed: 0, cancelled: 0 });
  });
});
