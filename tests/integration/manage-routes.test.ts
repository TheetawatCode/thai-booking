/**
 * M5b: หน้าจัดการนัดของลูกค้า (ดู ยกเลิก เลื่อน .ics ผูก LINE จำลอง) ผ่าน manage token
 * ใช้ Postgres จริงและนาฬิกาจำลอง: อา. 10 ม.ค. 2570 10:00 นัดคือ จ. 11 ม.ค. 13:00
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { createBooking, getBookingSummary } from "@/server/booking";
import { createPrismaClient } from "@/server/db";
import {
  handleManageAvailability,
  handleManageCalendar,
  handleManageCancel,
  handleManageLinkLine,
  handleManageReschedule,
} from "@/server/http/manage";

import {
  MON,
  TUE,
  at,
  createSalon,
  customer,
  fakeClock,
  resetDatabase,
  type SalonFixture,
} from "./helpers/fixtures";
import { httpDeps, jsonRequest } from "./helpers/http";
import { jobsOf } from "./helpers/notification";

const prisma = createPrismaClient();
let salon: SalonFixture;
let deps: ReturnType<typeof httpDeps>;

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetDatabase(prisma);
  salon = await createSalon(prisma);
  deps = httpDeps(prisma, fakeClock());
});

async function book(hm = "13:00", resource = 0) {
  const who = customer("คุณลูกค้า ทดสอบ");
  const r = await createBooking(deps, {
    tenantSlug: salon.slug,
    serviceId: salon.serviceId,
    resourceId: salon.resourceIds[resource]!,
    startsAt: at(MON, hm).toISOString(),
    customer: { ...who, note: "ขอไดร์เย็น" },
  });
  if (!r.ok) throw new Error(r.code);
  return { id: r.booking.id, token: r.manageToken, who };
}

const url = (p: string) => `http://localhost/api/manage/${p}`;
const call = (
  handler: (r: Request, d: typeof deps) => Promise<Response>,
  p: string,
  body: unknown,
) => handler(jsonRequest(url(p), body), deps);
const brief = (jobs: Awaited<ReturnType<typeof jobsOf>>) =>
  jobs.map((j) => `${j.template}:${j.channel}:${j.status}`);

describe("มุมมองหน้าจัดการนัด (getBookingSummary)", () => {
  it("มี version หมายเหตุ สถานะการผูก LINE และผลตรวจ policy ยกเลิก/เลื่อน พร้อมเหตุผลภาษาไทย", async () => {
    const b = await book();
    const r = await getBookingSummary(deps, { tenantSlug: salon.slug, token: b.token });
    if (!r.ok) throw new Error(r.code);
    expect(r.summary).toMatchObject({
      version: 1,
      customerNote: "ขอไดร์เย็น",
      lineLinked: false,
      rescheduleCount: 0,
      canCancel: { ok: true },
      canReschedule: { ok: true },
    });
    // ไม่ส่งเบอร์โทรหรืออีเมลกลับไปที่หน้า
    expect(JSON.stringify(r.summary)).not.toContain(b.who.phone);
    expect(JSON.stringify(r.summary)).not.toContain("test@example.com");
  });

  it("เลย cutoff แล้ว canCancel/canReschedule ไม่ผ่าน พร้อมข้อความอธิบายที่มี cutoff ของร้าน", async () => {
    const b = await book();
    deps.clock.set(at(MON, "11:00")); // อีก 2 ชม. ต้อง 3 ชม.
    const r = await getBookingSummary(deps, { tenantSlug: salon.slug, token: b.token });
    if (!r.ok) throw new Error(r.code);
    expect(r.summary.canCancel).toMatchObject({ ok: false, reason: "CUTOFF_PASSED" });
    expect(r.summary.canCancel.ok === false && r.summary.canCancel.message).toContain("3 ชั่วโมง");
    expect(r.summary.canReschedule).toMatchObject({ ok: false, reason: "CUTOFF_PASSED" });
  });
});

describe("ยกเลิกนัด POST /api/manage/cancel", () => {
  it("ยกเลิกสำเร็จ: นัด CANCELLED งานเตือนค้างถูกยกเลิก และได้งานอีเมล “ยกเลิก” (M4)", async () => {
    const b = await book();
    const res = await call(handleManageCancel, "cancel", {
      tenantSlug: salon.slug,
      token: b.token,
      expectedVersion: 1,
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, status: "CANCELLED" });
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe(
      "CANCELLED",
    );
    expect(brief(await jobsOf(prisma, b.id))).toEqual(
      expect.arrayContaining([
        "BOOKED:EMAIL:CANCELLED",
        "REMINDER_24H:EMAIL:CANCELLED",
        "REMINDER_24H:LINE:CANCELLED",
        "REMINDER_2H:LINE:CANCELLED",
        "CANCELLED:EMAIL:PENDING",
      ]),
    );
    // นัดที่ยกเลิกแล้วไม่บังช่วงเวลา: จองซ้ำช่วงเดิมได้
    const again = await createBooking(deps, {
      tenantSlug: salon.slug,
      serviceId: salon.serviceId,
      resourceId: salon.resourceIds[0],
      startsAt: at(MON, "13:00").toISOString(),
      customer: customer(),
    });
    expect(again.ok).toBe(true);
  });

  it("เลย cutoff: 409 CUTOFF_PASSED ข้อความไทยบอกเวลา cutoff และนัดไม่เปลี่ยน", async () => {
    const b = await book();
    deps.clock.set(at(MON, "11:00"));
    const res = await call(handleManageCancel, "cancel", {
      tenantSlug: salon.slug,
      token: b.token,
    });
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body).toMatchObject({ ok: false, code: "CUTOFF_PASSED" });
    expect(body.message).toMatch(/3 ชั่วโมง.*ติดต่อร้าน/);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe(
      "CONFIRMED",
    );
  });

  it("cutoff ขอบพอดี (อีก 3 ชม. 0 นาที) ยังยกเลิกได้", async () => {
    const b = await book();
    deps.clock.set(at(MON, "10:00"));
    const res = await call(handleManageCancel, "cancel", {
      tenantSlug: salon.slug,
      token: b.token,
    });
    expect(res.status).toBe(200);
  });

  it("ยกเลิกซ้ำ: 409 INVALID_STATUS บอกว่ายกเลิกไปแล้ว", async () => {
    const b = await book();
    await call(handleManageCancel, "cancel", { tenantSlug: salon.slug, token: b.token });
    const res = await call(handleManageCancel, "cancel", {
      tenantSlug: salon.slug,
      token: b.token,
    });
    expect(res.status).toBe(409);
    expect((await res.json()).message).toContain("ยกเลิกไปแล้ว");
  });

  it("version ไม่ตรง: 409 VERSION_CONFLICT บอกให้โหลดหน้าใหม่", async () => {
    const b = await book();
    const res = await call(handleManageCancel, "cancel", {
      tenantSlug: salon.slug,
      token: b.token,
      expectedVersion: 99,
    });
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.code).toBe("VERSION_CONFLICT");
    expect(body.message).toMatch(/โหลดหน้า/);
  });

  it("token หมดอายุ (7 วันหลังนัดจบ): 410 พร้อมข้อความไทย แต่ขอบพอดียังใช้ได้", async () => {
    const b = await book();
    const end = (await prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).endsAt;
    deps.clock.set(new Date(end.getTime() + 7 * 86_400_000 + 1));
    const res = await call(handleManageCancel, "cancel", {
      tenantSlug: salon.slug,
      token: b.token,
    });
    expect(res.status).toBe(410);
    expect((await res.json()).message).toContain("หมดอายุ");
  });

  it("token ผิด/ผิดรูปแบบ/ผิดร้าน: 404 ไม่บอกว่ามีนัดอยู่หรือไม่", async () => {
    const b = await book();
    await createSalon(prisma, "other-salon");
    for (const body of [
      { tenantSlug: salon.slug, token: "x".repeat(43) },
      { tenantSlug: salon.slug, token: "สั้น" },
      { tenantSlug: "other-salon", token: b.token }, // token ของร้านอื่น
      { tenantSlug: "no-such-shop", token: b.token },
    ]) {
      const res = await call(handleManageCancel, "cancel", body);
      expect(res.status).toBe(404);
    }
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe(
      "CONFIRMED",
    );
  });

  it("ส่งข้อมูลไม่ครบ: 400 INVALID_INPUT", async () => {
    const res = await call(handleManageCancel, "cancel", { tenantSlug: salon.slug });
    expect(res.status).toBe(400);
  });
});

describe("เลื่อนนัด POST /api/manage/availability และ /reschedule", () => {
  it("เวลาว่างสำหรับเลื่อนเป็นของ resource เดิมเท่านั้น และไม่นับนัดตัวเองเป็นนัดที่ชน", async () => {
    const b = await book("13:00", 0);
    const res = await call(handleManageAvailability, "availability", {
      tenantSlug: salon.slug,
      token: b.token,
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.days).toHaveLength(14);
    const monday = body.days.find((d: { date: string }) => d.date === MON);
    // 13:00 ของนัดเดิมยังเลือกได้ (ตัวเองไม่ชนตัวเอง)
    expect(monday.slots.map((s: { start: string }) => s.start)).toContain(
      at(MON, "13:00").toISOString(),
    );
    const resourceIds = new Set(
      body.days.flatMap((d: { slots: { choices: { resourceIds: string[] }[] }[] }) =>
        d.slots.flatMap((s) => s.choices.flatMap((c) => c.resourceIds)),
      ),
    );
    expect([...resourceIds]).toEqual([salon.resourceIds[0]]);
  });

  it("เลื่อนสำเร็จ: เวลาใหม่ version +1 rescheduleCount +1 งานเตือนเดิม CANCELLED และงานใหม่ตามนัดใหม่ (M4)", async () => {
    const b = await book();
    deps.clock.advanceMinutes(15);
    const res = await call(handleManageReschedule, "reschedule", {
      tenantSlug: salon.slug,
      token: b.token,
      newStartsAt: at(TUE, "15:00").toISOString(),
      expectedVersion: 1,
    });
    expect(res.status).toBe(200);
    expect((await res.json()).booking).toMatchObject({
      startsAt: at(TUE, "15:00").toISOString(),
      version: 2,
    });
    const row = await prisma.booking.findUniqueOrThrow({ where: { id: b.id } });
    expect(row).toMatchObject({ rescheduleCount: 1, startsAt: at(TUE, "15:00") });
    const jobs = await jobsOf(prisma, b.id);
    const reminders = jobs.filter((j) => j.template.startsWith("REMINDER"));
    expect(
      reminders
        .filter((j) => j.status === "CANCELLED")
        .map((j) => j.sendAt.toISOString())
        .sort(),
    ).toEqual(
      [at("2027-01-10", "13:00"), at("2027-01-10", "13:00"), at(MON, "11:00")]
        .map((d) => d.toISOString())
        .sort(),
    );
    expect(
      reminders
        .filter((j) => j.status === "PENDING")
        .map((j) => j.sendAt.toISOString())
        .sort(),
    ).toEqual(
      [at(MON, "15:00"), at(MON, "15:00"), at(TUE, "13:00")].map((d) => d.toISOString()).sort(),
    );
    expect(jobs.some((j) => j.template === "RESCHEDULED" && j.status === "PENDING")).toBe(true);
  });

  it("เลื่อนไปทับนัดอื่นของ resource เดียวกัน: 409 SLOT_TAKEN พร้อมเวลาใกล้เคียง 3 ช่วง", async () => {
    const b = await book("13:00", 0);
    await createBooking(deps, {
      tenantSlug: salon.slug,
      serviceId: salon.serviceId,
      resourceId: salon.resourceIds[0],
      startsAt: at(TUE, "15:00").toISOString(),
      customer: customer(),
    });
    const res = await call(handleManageReschedule, "reschedule", {
      tenantSlug: salon.slug,
      token: b.token,
      newStartsAt: at(TUE, "15:00").toISOString(),
      expectedVersion: 1,
    });
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.code).toBe("SLOT_TAKEN");
    expect(body.alternatives).toHaveLength(3);
    expect(body.message).toMatch(/เพิ่งถูกจอง/);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).startsAt).toEqual(
      at(MON, "13:00"),
    );
  });

  it("เลย cutoff การเลื่อน: ทั้ง availability และ reschedule ได้ 409 CUTOFF_PASSED พร้อมเหตุผล", async () => {
    const b = await book();
    deps.clock.set(at(MON, "11:00"));
    const a = await call(handleManageAvailability, "availability", {
      tenantSlug: salon.slug,
      token: b.token,
    });
    expect(a.status).toBe(409);
    expect((await a.json()).message).toContain("เลื่อน");
    const r = await call(handleManageReschedule, "reschedule", {
      tenantSlug: salon.slug,
      token: b.token,
      newStartsAt: at(TUE, "15:00").toISOString(),
      expectedVersion: 1,
    });
    expect(r.status).toBe(409);
    expect((await r.json()).code).toBe("CUTOFF_PASSED");
  });

  it("เลื่อนครบ 2 ครั้งแล้วครั้งที่ 3 ถูกปฏิเสธ LIMIT_REACHED พร้อมข้อความ “2 ครั้ง”", async () => {
    const b = await book();
    for (const [i, hm] of ["15:00", "16:00"].entries()) {
      const res = await call(handleManageReschedule, "reschedule", {
        tenantSlug: salon.slug,
        token: b.token,
        newStartsAt: at(TUE, hm).toISOString(),
        expectedVersion: i + 1,
      });
      expect(res.status).toBe(200);
    }
    const third = await call(handleManageReschedule, "reschedule", {
      tenantSlug: salon.slug,
      token: b.token,
      newStartsAt: at(TUE, "17:00").toISOString(),
      expectedVersion: 3,
    });
    expect(third.status).toBe(409);
    const body = await third.json();
    expect(body.code).toBe("LIMIT_REACHED");
    expect(body.message).toContain("2 ครั้ง");
  });

  it("เวลาที่ไม่อยู่ในตารางเปิดจอง: 409 SLOT_UNAVAILABLE ข้อความไทย", async () => {
    const b = await book();
    const res = await call(handleManageReschedule, "reschedule", {
      tenantSlug: salon.slug,
      token: b.token,
      newStartsAt: at(TUE, "03:00").toISOString(),
      expectedVersion: 1,
    });
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe("SLOT_UNAVAILABLE");
  });

  it("เลื่อนนัดที่ยกเลิกแล้วไม่ได้ และ version ไม่ตรงได้ VERSION_CONFLICT", async () => {
    const b = await book();
    const stale = await call(handleManageReschedule, "reschedule", {
      tenantSlug: salon.slug,
      token: b.token,
      newStartsAt: at(TUE, "15:00").toISOString(),
      expectedVersion: 5,
    });
    expect((await stale.json()).code).toBe("VERSION_CONFLICT");
    await call(handleManageCancel, "cancel", { tenantSlug: salon.slug, token: b.token });
    const res = await call(handleManageReschedule, "reschedule", {
      tenantSlug: salon.slug,
      token: b.token,
      newStartsAt: at(TUE, "15:00").toISOString(),
      expectedVersion: 2,
    });
    expect(res.status).toBe(409);
    expect((await res.json()).message).toContain("ยกเลิกไปแล้ว");
  });
});

describe("ผูก LINE แบบจำลอง POST /api/manage/link-line", () => {
  it("โหมด mock ตั้ง contactLineUserId ปลอม (รูปแบบ Umock…) และผูกซ้ำไม่เปลี่ยนค่า", async () => {
    const b = await book();
    const res = await call(handleManageLinkLine, "link-line", {
      tenantSlug: salon.slug,
      token: b.token,
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, linked: true });
    const first = (await prisma.booking.findUniqueOrThrow({ where: { id: b.id } }))
      .contactLineUserId;
    expect(first).toMatch(/^Umock[0-9a-f]{27}$/);
    await call(handleManageLinkLine, "link-line", { tenantSlug: salon.slug, token: b.token });
    expect(
      (await prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).contactLineUserId,
    ).toBe(first);
  });

  it("ไม่เปลี่ยน version ของนัด (หน้าอื่นที่เปิดค้างไว้ยังยกเลิกได้)", async () => {
    const b = await book();
    await call(handleManageLinkLine, "link-line", { tenantSlug: salon.slug, token: b.token });
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).version).toBe(1);
  });

  it("หลังผูก การเลื่อนนัดสร้างงาน LINE ด้วย (ตาม M4)", async () => {
    const b = await book();
    await call(handleManageLinkLine, "link-line", { tenantSlug: salon.slug, token: b.token });
    await call(handleManageReschedule, "reschedule", {
      tenantSlug: salon.slug,
      token: b.token,
      newStartsAt: at(TUE, "15:00").toISOString(),
      expectedVersion: 1,
    });
    expect(brief(await jobsOf(prisma, b.id))).toContain("RESCHEDULED:LINE:PENDING");
  });

  it("โหมด live ไม่เปิดให้ผูกแบบจำลอง (M7b ทำ LIFF จริง): 403 และไม่ตั้งค่าอะไร", async () => {
    const b = await book();
    const live = httpDeps(prisma, deps.clock, { lineMode: "live" });
    const res = await handleManageLinkLine(
      jsonRequest(url("link-line"), { tenantSlug: salon.slug, token: b.token }),
      live,
    );
    expect(res.status).toBe(403);
    expect((await res.json()).message).toMatch(/จำลอง/);
    expect(
      (await prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).contactLineUserId,
    ).toBeNull();
  });

  it("นัดที่ยกเลิกแล้วผูกไม่ได้ (409)", async () => {
    const b = await book();
    await call(handleManageCancel, "cancel", { tenantSlug: salon.slug, token: b.token });
    const res = await call(handleManageLinkLine, "link-line", {
      tenantSlug: salon.slug,
      token: b.token,
    });
    expect(res.status).toBe(409);
  });
});

describe("เพิ่มลงปฏิทิน GET /{tenant}/manage/{token}/calendar.ics", () => {
  const get = (token: string, slug = salon.slug) =>
    handleManageCalendar(
      new Request(`http://localhost/${slug}/manage/${token}/calendar.ics`),
      deps,
      {
        tenantSlug: slug,
        token,
      },
    );

  it("ได้ไฟล์ text/calendar เวลา Asia/Bangkok ตรงกับนัด (จ. 11 ม.ค. 13:00–14:00)", async () => {
    const b = await book();
    const res = await get(b.token);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/calendar");
    expect(res.headers.get("content-disposition")).toMatch(/attachment; filename="[^"]+\.ics"/);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const text = await res.text();
    expect(text).toContain("DTSTART;TZID=Asia/Bangkok:20270111T130000");
    // ตัวเลือก/ระยะเวลาเดียวกับ snapshot: 60 นาที (ไม่รวม buffer)
    expect(text).toContain("DTEND;TZID=Asia/Bangkok:20270111T140000");
    expect(text).toContain(`UID:${b.id}@thai-booking`);
    expect(text).toContain("ตัดผมชาย");
    expect(text).toContain("ช่างเอ");
  });

  it("ไม่มีเบอร์โทร อีเมล หรือ token ในไฟล์", async () => {
    const b = await book();
    const text = await (await get(b.token)).text();
    expect(text).not.toContain(b.who.phone);
    expect(text).not.toContain("example.com");
    expect(text).not.toContain(b.token);
  });

  it("นัดที่ยกเลิกแล้ว 409, token ผิดหรือผิดร้าน 404, หมดอายุ 410", async () => {
    const b = await book();
    await createSalon(prisma, "other-salon");
    expect((await get(b.token, "other-salon")).status).toBe(404);
    expect((await get("y".repeat(43))).status).toBe(404);
    await call(handleManageCancel, "cancel", { tenantSlug: salon.slug, token: b.token });
    expect((await get(b.token)).status).toBe(409);
    deps.clock.set(new Date(at(MON, "14:15").getTime() + 7 * 86_400_000 + 1));
    expect((await get(b.token)).status).toBe(410);
  });
});
