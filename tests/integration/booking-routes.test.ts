/**
 * M5a: route handler ของหน้าจอง
 *  - GET /api/availability  เวลาว่าง 14 วัน
 *  - POST /api/bookings     สร้างนัดผ่าน createBooking (SLOT_TAKEN ได้ 409 พร้อมเวลาใกล้เคียง)
 * route ใช้นาฬิกาจริง จึงอ่านเวลาว่างจาก API แล้วจองจุดนั้น ไม่ฝังวันที่ในเทสต์
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { GET as getAvailabilityRoute } from "@/app/api/availability/route";
import { POST as postBookingRoute } from "@/app/api/bookings/route";
import { createPrismaClient } from "@/server/db";
import { seedDemo } from "@/server/seed";

import { customer, resetDatabase } from "./helpers/fixtures";

const prisma = createPrismaClient();

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetDatabase(prisma);
  await seedDemo(prisma);
});

interface AvailabilityBody {
  today: string;
  timezone: string;
  days: {
    date: string;
    slots: { start: string; choices: { slots: number; end: string; resourceIds: string[] }[] }[];
    open: { start: string; resourceIds: string[] }[];
  }[];
}

async function petService() {
  return prisma.service.findFirstOrThrow({
    where: { tenant: { slug: "puifai-pet" } },
    include: { options: true },
  });
}

function availabilityRequest(params: Record<string, string>) {
  const url = new URL("http://localhost/api/availability");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return new Request(url);
}

function bookingRequest(body: unknown) {
  return new Request("http://localhost/api/bookings", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function firstFreeSlot(serviceId: string, optionIds: string[] = []) {
  const res = await getAvailabilityRoute(
    availabilityRequest({
      tenant: "puifai-pet",
      service: serviceId,
      ...(optionIds.length ? { options: optionIds.join(",") } : {}),
    }),
  );
  const body = (await res.json()) as AvailabilityBody;
  for (const day of body.days) {
    if (day.slots[0])
      return { body, start: day.slots[0].start, resourceIds: day.slots[0].choices[0]!.resourceIds };
  }
  throw new Error("ไม่มีเวลาว่างเลยใน 14 วัน");
}

describe("GET /api/availability", () => {
  it("ได้ 200 พร้อม 14 วันและเวลาเป็น ISO ที่ตรงกับเขตเวลาไทย", async () => {
    const service = await petService();
    const res = await getAvailabilityRoute(
      availabilityRequest({ tenant: "puifai-pet", service: service.id }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    const body = (await res.json()) as AvailabilityBody;
    expect(body.timezone).toBe("Asia/Bangkok");
    expect(body.days).toHaveLength(14);
    expect(body.days.some((d) => d.slots.length > 0)).toBe(true);
  });

  it("ขาดพารามิเตอร์ได้ 400 และร้านหรือบริการที่ไม่มีได้ 404", async () => {
    expect((await getAvailabilityRoute(availabilityRequest({ tenant: "puifai-pet" }))).status).toBe(
      400,
    );
    const service = await petService();
    expect(
      (
        await getAvailabilityRoute(
          availabilityRequest({ tenant: "court-one", service: service.id }),
        )
      ).status,
    ).toBe(404);
    expect(
      (await getAvailabilityRoute(availabilityRequest({ tenant: "no-such", service: service.id })))
        .status,
    ).toBe(404);
  });

  it("serviceId ที่ไม่ใช่ UUID ได้ 400 ไม่ใช่ 500", async () => {
    const res = await getAvailabilityRoute(
      availabilityRequest({ tenant: "puifai-pet", service: "not-a-uuid" }),
    );
    expect(res.status).toBe(400);
  });
});

describe("POST /api/bookings", () => {
  it("จองสำเร็จได้ 201 พร้อม manage token และนัดมีผลในฐานข้อมูล", async () => {
    const service = await petService();
    const large = service.options.find((o) => o.label === "L")!;
    const { start } = await firstFreeSlot(service.id, [large.id]);
    const res = await postBookingRoute(
      bookingRequest({
        tenantSlug: "puifai-pet",
        serviceId: service.id,
        resourceId: "ANY",
        optionIds: [large.id],
        startsAt: start,
        customer: customer("คุณทดสอบ"),
      }),
    );
    expect(res.status).toBe(201);
    const body = (await res.json()) as {
      ok: true;
      manageToken: string;
      booking: { id: string; status: string; startsAt: string; endsAt: string };
    };
    expect(body.manageToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(body.booking.status).toBe("CONFIRMED");
    expect(await prisma.booking.count()).toBe(1);
    expect(
      new Date(body.booking.endsAt).getTime() - new Date(body.booking.startsAt).getTime(),
    ).toBe(120 * 60_000);
  });

  it("จองจุดเดียวกันอีกครั้งจน resource หมดได้ 409 SLOT_TAKEN พร้อมเวลาใกล้เคียง", async () => {
    const service = await petService();
    const { start, resourceIds } = await firstFreeSlot(service.id);
    const post = (resourceId: string) =>
      postBookingRoute(
        bookingRequest({
          tenantSlug: "puifai-pet",
          serviceId: service.id,
          resourceId,
          startsAt: start,
          customer: customer(),
        }),
      );
    for (const id of resourceIds) expect((await post(id)).status).toBe(201);

    const res = await post(resourceIds[0]!);
    expect(res.status).toBe(409);
    const body = (await res.json()) as {
      ok: false;
      code: string;
      alternatives: { startsAt: string; endsAt: string }[];
    };
    expect(body.code).toBe("SLOT_TAKEN");
    expect(body.alternatives).toHaveLength(3);
    for (const alt of body.alternatives) {
      expect(new Date(alt.endsAt).getTime()).toBeGreaterThan(new Date(alt.startsAt).getTime());
    }
  });

  it("ข้อมูลไม่ครบหรือเบอร์ผิดได้ 400 พร้อมข้อความไทยบอกวิธีแก้", async () => {
    const service = await petService();
    const { start } = await firstFreeSlot(service.id);
    const res = await postBookingRoute(
      bookingRequest({
        tenantSlug: "puifai-pet",
        serviceId: service.id,
        resourceId: "ANY",
        startsAt: start,
        customer: { name: "คุณทดสอบ", phone: "123" },
      }),
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as {
      code: string;
      issues: { path: string; message: string }[];
    };
    expect(body.code).toBe("INVALID_INPUT");
    expect(body.issues.find((i) => i.path === "customer.phone")?.message).toContain("เบอร์โทร");
    expect(await prisma.booking.count()).toBe(0);
  });

  it("body ที่ไม่ใช่ JSON ได้ 400 และ slug ที่ไม่มีร้านได้ 404", async () => {
    const bad = await postBookingRoute(
      new Request("http://localhost/api/bookings", { method: "POST", body: "{not json" }),
    );
    expect(bad.status).toBe(400);

    const service = await petService();
    const { start } = await firstFreeSlot(service.id);
    const res = await postBookingRoute(
      bookingRequest({
        tenantSlug: "no-such",
        serviceId: service.id,
        resourceId: "ANY",
        startsAt: start,
        customer: customer(),
      }),
    );
    expect(res.status).toBe(404);
  });

  it("ไม่รับ tenantId จาก client: ฟิลด์ที่เกินมาถูกเมินและนัดอยู่ในร้านจาก slug เท่านั้น", async () => {
    const service = await petService();
    const court = await prisma.tenant.findUniqueOrThrow({ where: { slug: "court-one" } });
    const { start } = await firstFreeSlot(service.id);
    const res = await postBookingRoute(
      bookingRequest({
        tenantSlug: "puifai-pet",
        tenantId: court.id,
        serviceId: service.id,
        resourceId: "ANY",
        startsAt: start,
        customer: customer(),
      }),
    );
    expect(res.status).toBe(201);
    const row = await prisma.booking.findFirstOrThrow();
    expect(row.tenantId).not.toBe(court.id);
  });
});
