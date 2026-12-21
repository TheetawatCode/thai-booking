/**
 * Spec §8: rate limit ที่ endpoint จองและหน้าจัดการนัดต่อ IP (ใช้นาฬิกาจำลอง ผลซ้ำเดิมทุกครั้ง)
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { createPrismaClient } from "@/server/db";
import { handleCreateBooking } from "@/server/http/bookings";
import { BOOKING_LIMIT, MANAGE_LIMIT, guardManagePage } from "@/server/http/limits";
import { handleManageCancel } from "@/server/http/manage";

import { fakeClock, resetDatabase } from "./helpers/fixtures";
import { httpDeps, ipHeader, jsonRequest } from "./helpers/http";

const prisma = createPrismaClient();

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetDatabase(prisma);
});

const bookingReq = (ip: string) =>
  jsonRequest("http://localhost/api/bookings", { tenantSlug: "x" }, ipHeader(ip));

describe("rate limit ของ POST /api/bookings", () => {
  it("เพดานคือ 10 ครั้งต่อ 10 นาทีต่อ IP", () => {
    expect(BOOKING_LIMIT).toEqual({ max: 10, windowMs: 10 * 60_000 });
  });

  it("ยิงเกินเพดานต่อ IP แล้วได้ 429 พร้อมข้อความไทยและ Retry-After", async () => {
    const deps = httpDeps(prisma, fakeClock());
    for (let i = 0; i < BOOKING_LIMIT.max; i++) {
      const res = await handleCreateBooking(bookingReq("203.0.113.5"), deps);
      expect(res.status).toBe(400); // ผ่านด่าน rate limit แล้วไปตกที่ตรวจ input
    }
    const blocked = await handleCreateBooking(bookingReq("203.0.113.5"), deps);
    expect(blocked.status).toBe(429);
    const body = await blocked.json();
    expect(body).toMatchObject({ ok: false, code: "RATE_LIMITED", retryAfterSec: 600 });
    expect(body.message).toMatch(/บ่อยเกินไป.*รอ.*แล้วลองใหม่/);
    expect(blocked.headers.get("retry-after")).toBe("600");
    expect(blocked.headers.get("cache-control")).toBe("no-store");
  });

  it("IP อื่นไม่ถูกจำกัดไปด้วย", async () => {
    const deps = httpDeps(prisma, fakeClock());
    for (let i = 0; i <= BOOKING_LIMIT.max; i++) {
      await handleCreateBooking(bookingReq("203.0.113.5"), deps);
    }
    const other = await handleCreateBooking(bookingReq("203.0.113.6"), deps);
    expect(other.status).toBe(400);
  });

  it("รอครบ 10 นาทีแล้วใช้ได้อีก (นาฬิกาจำลอง)", async () => {
    const clock = fakeClock();
    const deps = httpDeps(prisma, clock);
    for (let i = 0; i < BOOKING_LIMIT.max; i++)
      await handleCreateBooking(bookingReq("198.51.100.1"), deps);
    expect((await handleCreateBooking(bookingReq("198.51.100.1"), deps)).status).toBe(429);
    clock.advanceMinutes(9.5);
    const early = await handleCreateBooking(bookingReq("198.51.100.1"), deps);
    expect(early.status).toBe(429);
    expect((await early.json()).retryAfterSec).toBe(30);
    clock.advanceMinutes(0.5);
    expect((await handleCreateBooking(bookingReq("198.51.100.1"), deps)).status).toBe(400);
  });

  it("ใช้ IP แรกใน X-Forwarded-For (ตัวที่อยู่หน้าสุดคือไคลเอนต์)", async () => {
    const deps = httpDeps(prisma, fakeClock());
    const req = () =>
      jsonRequest(
        "http://localhost/api/bookings",
        {},
        { "x-forwarded-for": "203.0.113.7, 10.0.0.1" },
      );
    for (let i = 0; i < BOOKING_LIMIT.max; i++) await handleCreateBooking(req(), deps);
    expect((await handleCreateBooking(req(), deps)).status).toBe(429);
  });
});

describe("rate limit ของหน้าจัดการนัด", () => {
  it("เพดานคือ 60 ครั้งต่อ 10 นาทีต่อ IP", () => {
    expect(MANAGE_LIMIT).toEqual({ max: 60, windowMs: 10 * 60_000 });
  });

  it("เปิดหน้าจัดการนัดเกินเพดานแล้วได้ 429 ข้อความไทย (guard ที่ proxy)", async () => {
    const deps = httpDeps(prisma, fakeClock());
    const page = () =>
      new Request("http://localhost/lawan-atelier/manage/abc", {
        headers: ipHeader("203.0.113.9"),
      });
    for (let i = 0; i < MANAGE_LIMIT.max; i++) {
      expect(guardManagePage(page(), deps.limiters)).toBeNull();
    }
    const blocked = guardManagePage(page(), deps.limiters);
    expect(blocked?.status).toBe(429);
    expect(blocked?.headers.get("retry-after")).toBe("600");
    expect(blocked?.headers.get("content-type")).toContain("text/html");
    expect(await blocked?.text()).toMatch(/บ่อยเกินไป/);
  });

  it("เรียก API จัดการนัด (ยกเลิก) เกินเพดานแล้วได้ 429 โดยใช้โควตาร่วมกับหน้าจัดการนัด", async () => {
    const deps = httpDeps(prisma, fakeClock());
    for (let i = 0; i < MANAGE_LIMIT.max; i++) {
      expect(
        guardManagePage(
          new Request("http://localhost/lawan-atelier/manage/abc", {
            headers: ipHeader("203.0.113.10"),
          }),
          deps.limiters,
        ),
      ).toBeNull();
    }
    const res = await handleManageCancel(
      jsonRequest(
        "http://localhost/api/manage/cancel",
        { tenantSlug: "lawan-atelier", token: "x" },
        ipHeader("203.0.113.10"),
      ),
      deps,
    );
    expect(res.status).toBe(429);
    expect((await res.json()).message).toMatch(/บ่อยเกินไป/);
  });

  it("เส้นทางที่ไม่ใช่หน้าจัดการนัดไม่ถูกนับ", () => {
    const deps = httpDeps(prisma, fakeClock());
    for (let i = 0; i < MANAGE_LIMIT.max + 5; i++) {
      expect(
        guardManagePage(new Request("http://localhost/lawan-atelier"), deps.limiters),
      ).toBeNull();
    }
  });
});
