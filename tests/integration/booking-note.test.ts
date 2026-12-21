/** M5b: หมายเหตุของการจอง (Booking.customerNote ≤ 300 ตัวอักษร) เก็บในฐานข้อมูล ไม่ถูก log */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NOTE_MAX_LENGTH } from "@/domain/booking";
import { createBooking, type BookingDeps } from "@/server/booking";
import { createPrismaClient } from "@/server/db";
import { handleCreateBooking } from "@/server/http/bookings";

import {
  MON,
  at,
  createSalon,
  customer,
  fakeClock,
  resetDatabase,
  type SalonFixture,
} from "./helpers/fixtures";
import { httpDeps, jsonRequest } from "./helpers/http";

const prisma = createPrismaClient();
let salon: SalonFixture;
let deps: BookingDeps;

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetDatabase(prisma);
  salon = await createSalon(prisma);
  deps = { prisma, clock: fakeClock() };
});

afterEach(() => {
  vi.restoreAllMocks();
});

function input(note: string | undefined, hm = "13:00") {
  return {
    tenantSlug: salon.slug,
    serviceId: salon.serviceId,
    resourceId: salon.resourceIds[0],
    startsAt: at(MON, hm).toISOString(),
    customer: { ...customer(), ...(note === undefined ? {} : { note }) },
  };
}

describe("หมายเหตุ", () => {
  it("เก็บใน Booking.customerNote (ตัดช่องว่างหัวท้าย)", async () => {
    const r = await createBooking(deps, input("  ขอที่นั่งใกล้หน้าต่าง  "));
    if (!r.ok) throw new Error(r.code);
    const row = await prisma.booking.findUniqueOrThrow({ where: { id: r.booking.id } });
    expect(row.customerNote).toBe("ขอที่นั่งใกล้หน้าต่าง");
  });

  it("ไม่กรอกหรือกรอกแต่ช่องว่าง เก็บเป็น null", async () => {
    const a = await createBooking(deps, input(undefined, "13:00"));
    const b = await createBooking(deps, input("   ", "15:00"));
    if (!a.ok || !b.ok) throw new Error("ต้องจองสำเร็จ");
    const rows = await prisma.booking.findMany({
      where: { id: { in: [a.booking.id, b.booking.id] } },
    });
    expect(rows.map((r) => r.customerNote)).toEqual([null, null]);
  });

  it("300 ตัวอักษรพอดีผ่าน", async () => {
    const r = await createBooking(deps, input("ก".repeat(NOTE_MAX_LENGTH)));
    expect(r.ok).toBe(true);
  });

  it("301 ตัวอักษรถูกปฏิเสธด้วยข้อความไทยที่บอกวิธีแก้ และไม่เกิดนัด", async () => {
    const r = await createBooking(deps, input("ก".repeat(NOTE_MAX_LENGTH + 1)));
    expect(r).toMatchObject({ ok: false, code: "INVALID_INPUT" });
    if (r.ok || r.code !== "INVALID_INPUT") return;
    expect(r.issues[0]?.path).toBe("customer.note");
    expect(r.issues[0]?.message).toMatch(/300.*301.*1/);
    expect(await prisma.booking.count()).toBe(0);
  });

  it("นับเป็นตัวอักษรจริง: อีโมจิ 300 ตัวผ่าน (ไม่นับเป็น 600 หน่วย UTF-16)", async () => {
    const r = await createBooking(deps, input("😀".repeat(NOTE_MAX_LENGTH)));
    expect(r.ok).toBe(true);
  });

  it("ฐานข้อมูลมี CHECK ความยาวเป็นด่านสุดท้าย (ข้าม Zod ก็เขียนเกิน 300 ไม่ได้)", async () => {
    const r = await createBooking(deps, input("ok"));
    if (!r.ok) throw new Error(r.code);
    await expect(
      prisma.booking.update({
        where: { id: r.booking.id },
        data: { customerNote: "ก".repeat(NOTE_MAX_LENGTH + 1) },
      }),
    ).rejects.toThrow();
  });

  it("ผ่าน POST /api/bookings ได้ และค่าหมายเหตุไม่ถูก log (console/stdout)", async () => {
    const secret = "ห้ามปรากฏใน log-9f3a";
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => {}),
    );
    const res = await handleCreateBooking(
      jsonRequest("http://localhost/api/bookings", input(secret)),
      httpDeps(prisma, fakeClock()),
    );
    expect(res.status).toBe(201);
    const body = JSON.stringify(await res.json());
    expect(body).not.toContain(secret); // ไม่ส่งหมายเหตุกลับไปในคำตอบของการจอง
    for (const spy of spies) {
      expect(JSON.stringify(spy.mock.calls)).not.toContain(secret);
    }
    const row = await prisma.booking.findFirstOrThrow();
    expect(row.customerNote).toBe(secret);
  });

  it("หมายเหตุเกิน 300 ผ่าน API ได้ 400 พร้อมข้อความไทย", async () => {
    const res = await handleCreateBooking(
      jsonRequest("http://localhost/api/bookings", input("ก".repeat(301))),
      httpDeps(prisma, fakeClock()),
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.issues[0].message).toContain("300");
  });
});
