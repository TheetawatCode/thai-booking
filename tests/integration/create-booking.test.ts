import { createHash } from "node:crypto";

import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { addDays } from "@/domain/time";
import { createPrismaClient } from "@/server/db";
import { createBooking, type BookingDeps, type CreateBookingInput } from "@/server/booking";

import {
  MON,
  at,
  createSalon,
  customer,
  fakeClock,
  resetDatabase,
  type SalonFixture,
} from "./helpers/fixtures";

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

function input(over: Partial<CreateBookingInput> = {}): CreateBookingInput {
  return {
    tenantSlug: salon.slug,
    serviceId: salon.serviceId,
    resourceId: salon.resourceIds[0],
    startsAt: at(MON, "13:00").toISOString(),
    customer: customer(),
    ...over,
  };
}

async function blockedRangeOf(id: string) {
  const [row] = await prisma.$queryRaw<{ lower: Date; upper: Date }[]>`
    SELECT lower("blockedRange") AS lower, upper("blockedRange") AS upper
    FROM "Booking" WHERE id = ${id}::uuid`;
  return row;
}

describe("createBooking: สร้างนัด", () => {
  it("ร้านที่ autoConfirm สร้างนัดเป็น CONFIRMED และคำนวณเวลาจบกับ buffer ฝั่งเซิร์ฟเวอร์", async () => {
    const result = await createBooking(deps, input());
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.booking.status).toBe("CONFIRMED");
    expect(result.booking.resourceId).toBe(salon.resourceIds[0]);
    expect(result.booking.startsAt.toISOString()).toBe(at(MON, "13:00").toISOString());
    expect(result.booking.endsAt.toISOString()).toBe(at(MON, "14:00").toISOString());
    expect(result.booking.version).toBe(1);

    const range = await blockedRangeOf(result.booking.id);
    expect(range.lower.toISOString()).toBe(at(MON, "13:00").toISOString());
    expect(range.upper.toISOString()).toBe(at(MON, "14:15").toISOString());
  });

  it("ร้านที่ไม่ autoConfirm สร้างนัดเป็น PENDING", async () => {
    await resetDatabase(prisma);
    salon = await createSalon(prisma, "manual-salon", { autoConfirm: false });
    const result = await createBooking(deps, input());
    expect(result.ok && result.booking.status).toBe("PENDING");
  });

  it("ตัวเลือก VARIANT เพิ่มระยะเวลานัด", async () => {
    const result = await createBooking(deps, input({ optionIds: [salon.longHairOptionId] }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.booking.endsAt.toISOString()).toBe(at(MON, "14:30").toISOString());
    const range = await blockedRangeOf(result.booking.id);
    expect(range.upper.toISOString()).toBe(at(MON, "14:45").toISOString());
  });

  it("บันทึก BookingEvent ชนิด CREATED พร้อมสถานะและผู้กระทำ", async () => {
    const result = await createBooking(deps, input());
    if (!result.ok) throw new Error(result.code);
    const events = await prisma.bookingEvent.findMany({ where: { bookingId: result.booking.id } });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: "CREATED",
      fromStatus: null,
      toStatus: "CONFIRMED",
      actor: "CUSTOMER",
    });
    expect(events[0].at.toISOString()).toBe(deps.clock.now().toISOString());
  });

  it("manage token สุ่ม 32 ไบต์แบบ base64url และฐานข้อมูลเก็บแค่ sha256", async () => {
    const a = await createBooking(deps, input());
    const b = await createBooking(deps, input({ startsAt: at(MON, "15:00").toISOString() }));
    if (!a.ok || !b.ok) throw new Error("จองไม่สำเร็จ");

    expect(a.manageToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(a.manageToken, "base64url")).toHaveLength(32);
    expect(a.manageToken).not.toBe(b.manageToken);

    const row = await prisma.booking.findUniqueOrThrow({ where: { id: a.booking.id } });
    const expected = createHash("sha256").update(a.manageToken).digest("hex");
    expect(row.manageTokenHash).toBe(expected);
    expect(JSON.stringify(row)).not.toContain(a.manageToken);
  });

  it("ลูกค้าเบอร์เดิมในร้านเดียวกันใช้ Customer แถวเดิม", async () => {
    const c = customer();
    const a = await createBooking(deps, input({ customer: c }));
    const b = await createBooking(
      deps,
      input({
        customer: { ...c, phone: "081-555-" + c.phone.slice(6) },
        startsAt: at(MON, "16:00").toISOString(),
      }),
    );
    if (!a.ok || !b.ok) throw new Error("จองไม่สำเร็จ");
    expect(a.booking.customerId).toBe(b.booking.customerId);
    expect(await prisma.customer.count()).toBe(1);
  });

  it("เก็บข้อมูลติดต่อที่กรอกตอนจองไว้ในนัด (snapshot) โดยเบอร์เป็นตัวเลขล้วน", async () => {
    const result = await createBooking(
      deps,
      input({ customer: { name: "คุณสมมติ", phone: "081-555-0042", email: "s@example.com" } }),
    );
    if (!result.ok) throw new Error(result.code);
    const row = await prisma.booking.findUniqueOrThrow({ where: { id: result.booking.id } });
    expect(row).toMatchObject({
      contactName: "คุณสมมติ",
      contactPhone: "0815550042",
      contactEmail: "s@example.com",
    });
  });

  // ช่องโหว่: ฟอร์มจองเป็นสาธารณะ ถ้าการจองเขียนทับ Customer เดิมได้ ใครก็ใส่เบอร์คนอื่น
  // พร้อมอีเมลตัวเองแล้วรับการแจ้งเตือนและลิงก์จัดการนัดของเจ้าของเบอร์ได้
  it("จองด้วยเบอร์ของลูกค้าเดิมแต่ใส่ชื่อและอีเมลใหม่ ไม่แก้ Customer เดิม และนัดเดิมยังมีข้อมูลติดต่อของเจ้าของ", async () => {
    const phone = "0815550099";
    const owner = { name: "คุณเจ้าของเบอร์", phone, email: "owner@example.com" };
    const ownerBooking = await createBooking(deps, input({ customer: owner }));
    if (!ownerBooking.ok) throw new Error(ownerBooking.code);

    const other = await createBooking(
      deps,
      input({
        customer: { name: "คนอื่น", phone: "081-555-0099", email: "someone-else@example.com" },
        startsAt: at(MON, "16:00").toISOString(),
      }),
    );
    if (!other.ok) throw new Error(other.code);

    const customers = await prisma.customer.findMany();
    expect(customers).toHaveLength(1);
    expect(customers[0]).toMatchObject({ name: owner.name, phone, email: owner.email });

    const ownerRow = await prisma.booking.findUniqueOrThrow({
      where: { id: ownerBooking.booking.id },
    });
    expect(ownerRow).toMatchObject({
      contactName: owner.name,
      contactPhone: phone,
      contactEmail: owner.email,
    });

    // นัดใหม่ผูกกับ Customer เดิม แต่ข้อมูลติดต่อของนัดคือสิ่งที่ผู้จองคนนั้นกรอกเอง
    const otherRow = await prisma.booking.findUniqueOrThrow({ where: { id: other.booking.id } });
    expect(otherRow.customerId).toBe(ownerRow.customerId);
    expect(otherRow).toMatchObject({
      contactName: "คนอื่น",
      contactEmail: "someone-else@example.com",
    });
  });

  it("ลูกค้าเดิมที่ไม่มีอีเมล จองใหม่พร้อมอีเมลก็ไม่เติมอีเมลลง Customer", async () => {
    const phone = "0815550098";
    await createBooking(deps, input({ customer: { name: "คุณไม่มีอีเมล", phone } }));
    await createBooking(
      deps,
      input({
        customer: { name: "คุณไม่มีอีเมล", phone, email: "new@example.com" },
        startsAt: at(MON, "16:00").toISOString(),
      }),
    );
    const c = await prisma.customer.findFirstOrThrow({ where: { phone } });
    expect(c.email).toBeNull();
  });

  it("ยิงจองพร้อมกันด้วยเบอร์ใหม่เบอร์เดียวกัน ได้ Customer แถวเดียวและทุกคำขอจองสำเร็จ", async () => {
    const phone = "0815550097";
    const results = await Promise.all(
      ["10:00", "13:00", "16:00"].map((hm) =>
        createBooking(
          deps,
          input({ customer: { name: "คุณพร้อมกัน", phone }, startsAt: at(MON, hm).toISOString() }),
        ),
      ),
    );
    expect(results.every((r) => r.ok)).toBe(true);
    expect(await prisma.customer.count({ where: { phone } })).toBe(1);
  });

  it("เวลาที่ไม่อยู่ในช่วงว่างตาม Time Engine ได้ SLOT_UNAVAILABLE", async () => {
    // 19:30 + 60 นาที เลยเวลาปิด 20:00
    const late = await createBooking(deps, input({ startsAt: at(MON, "19:30").toISOString() }));
    expect(late).toMatchObject({ ok: false, code: "SLOT_UNAVAILABLE" });
    // ไม่อยู่บนตารางทุก 30 นาที
    const offGrid = await createBooking(deps, input({ startsAt: at(MON, "13:10").toISOString() }));
    expect(offGrid).toMatchObject({ ok: false, code: "SLOT_UNAVAILABLE" });
    // now = 10 ม.ค. 10:00 และ minLeadMin = 120 จึงจอง 11:30 ของวันเดียวกันไม่ได้
    const tooSoon = await createBooking(
      deps,
      input({ startsAt: at("2027-01-10", "11:30").toISOString() }),
    );
    expect(tooSoon).toMatchObject({ ok: false, code: "SLOT_UNAVAILABLE" });
    expect(await prisma.booking.count()).toBe(0);
  });

  it("input ไม่ถูกต้องได้ INVALID_INPUT และไม่เขียนฐานข้อมูล", async () => {
    const result = await createBooking(
      deps,
      input({ customer: { name: "", phone: "12345" }, startsAt: "ไม่ใช่เวลา" }),
    );
    expect(result).toMatchObject({ ok: false, code: "INVALID_INPUT" });
    expect(await prisma.booking.count()).toBe(0);
  });

  it("บริการหรือ resource ของร้านอื่นหาไม่เจอ (ไม่เชื่อ id จาก client)", async () => {
    const other = await createSalon(prisma, "other-salon");
    const wrongService = await createBooking(deps, input({ serviceId: other.serviceId }));
    expect(wrongService).toMatchObject({ ok: false, code: "NOT_FOUND" });
    const wrongResource = await createBooking(deps, input({ resourceId: other.resourceIds[0] }));
    expect(wrongResource).toMatchObject({ ok: false, code: "NOT_FOUND" });
    const wrongTenant = await createBooking(deps, input({ tenantSlug: "no-such-shop" }));
    expect(wrongTenant).toMatchObject({ ok: false, code: "NOT_FOUND" });
    expect(await prisma.booking.count()).toBe(0);
  });

  it("ร้านที่ไม่เปิดให้เลือก ANY ปฏิเสธคำขอแบบ ANY", async () => {
    await resetDatabase(prisma);
    salon = await createSalon(prisma, "no-any", { allowAnyResource: false });
    const result = await createBooking(deps, input({ resourceId: "ANY" }));
    expect(result).toMatchObject({ ok: false, code: "ANY_NOT_ALLOWED" });
  });
});

describe("createBooking: SLOT_TAKEN", () => {
  it("จองทับนัดเดิมได้ SLOT_TAKEN พร้อมเวลาว่างใกล้เคียง 3 ช่วงที่จองได้จริง", async () => {
    const first = await createBooking(deps, input());
    expect(first.ok).toBe(true);

    const second = await createBooking(deps, input());
    expect(second.ok).toBe(false);
    if (second.ok || second.code !== "SLOT_TAKEN") throw new Error("ควรได้ SLOT_TAKEN");

    // นัดแรกบัง [13:00, 14:15) ช่วงใหม่ยาว 60 + buffer 15 จึงต้องเริ่ม ≤ 11:45 หรือ ≥ 14:15
    // ใกล้ 13:00 ที่สุด: 11:30 กับ 14:30 (ห่าง 90 นาที) แล้ว 11:00 กับ 15:00 (120 นาที เท่ากันเลือกที่เร็วกว่า)
    expect(second.alternatives.map((a) => a.startsAt.toISOString())).toEqual([
      at(MON, "11:00").toISOString(),
      at(MON, "11:30").toISOString(),
      at(MON, "14:30").toISOString(),
    ]);
    expect(second.alternatives[0].endsAt.toISOString()).toBe(at(MON, "12:00").toISOString());

    // แต่ละช่วงที่เสนอต้องจองได้จริง (ลองทีละช่วงแล้วลบทิ้ง เพราะช่วงที่เสนออาจทับกันเอง)
    for (const alt of second.alternatives) {
      const retry = await createBooking(deps, input({ startsAt: alt.startsAt.toISOString() }));
      expect(retry.ok, `ช่วง ${alt.startsAt.toISOString()} ต้องจองได้จริง`).toBe(true);
      if (retry.ok)
        await prisma.$executeRaw`DELETE FROM "Booking" WHERE id = ${retry.booking.id}::uuid`;
    }
  });

  it("ANY เลือก resource ที่มีนัดในวันนั้นน้อยกว่า", async () => {
    const [r1, r2] = salon.resourceIds;
    await createBooking(deps, input({ resourceId: r1, startsAt: at(MON, "10:00").toISOString() }));
    await createBooking(deps, input({ resourceId: r1, startsAt: at(MON, "16:00").toISOString() }));
    await createBooking(deps, input({ resourceId: r2, startsAt: at(MON, "10:00").toISOString() }));

    const result = await createBooking(deps, input({ resourceId: "ANY" }));
    expect(result.ok && result.booking.resourceId).toBe(r2);
  });

  it("ANY ที่จำนวนนัดเท่ากันเลือกตาม sortOrder", async () => {
    const result = await createBooking(deps, input({ resourceId: "ANY" }));
    expect(result.ok && result.booking.resourceId).toBe(salon.resourceIds[0]);
  });

  it("ANY ที่ resource ตัวแรกไม่ว่างแล้วไปใช้ตัวถัดไป", async () => {
    await createBooking(deps, input({ resourceId: salon.resourceIds[0] }));
    const result = await createBooking(deps, input({ resourceId: "ANY" }));
    expect(result.ok && result.booking.resourceId).toBe(salon.resourceIds[1]);
  });
});

describe("createBooking: ยิงพร้อมกัน", () => {
  it("ยิง 20 คำขอ resource และเวลาเดียวกันพร้อมกัน สำเร็จ 1 พอดี อีก 19 ได้ SLOT_TAKEN (10 รอบติด)", async () => {
    for (let round = 0; round < 10; round++) {
      // แต่ละรอบใช้วันใหม่ (11–20 ม.ค.) เวลา 13:00 กับช่างคนเดิม
      const startsAt = at(addDays(MON, round), "13:00");
      const resourceId = salon.resourceIds[0];

      const results = await Promise.all(
        Array.from({ length: 20 }, () =>
          createBooking(deps, input({ resourceId, startsAt: startsAt.toISOString() })),
        ),
      );

      const ok = results.filter((r) => r.ok);
      const taken = results.filter((r) => !r.ok && r.code === "SLOT_TAKEN");
      expect(ok, `รอบที่ ${round + 1}`).toHaveLength(1);
      expect(taken, `รอบที่ ${round + 1}`).toHaveLength(19);

      const active = await prisma.booking.count({
        where: { resourceId, startsAt, status: { in: ["PENDING", "CONFIRMED"] } },
      });
      expect(active, `รอบที่ ${round + 1}`).toBe(1);
    }
  });

  it("ANY ที่มี resource ว่าง 2 ตัว ยิงพร้อมกัน 3 คำขอ สำเร็จ 2 ถูกปฏิเสธ 1 (10 รอบติด)", async () => {
    for (let round = 0; round < 10; round++) {
      const startsAt = at(addDays(MON, round), "13:00").toISOString();

      const results = await Promise.all(
        Array.from({ length: 3 }, () =>
          createBooking(deps, input({ resourceId: "ANY", startsAt })),
        ),
      );

      const ok = results.flatMap((r) => (r.ok ? [r.booking.resourceId] : []));
      const taken = results.filter((r) => !r.ok && r.code === "SLOT_TAKEN");
      expect(ok.toSorted(), `รอบที่ ${round + 1}`).toEqual([...salon.resourceIds].toSorted());
      expect(taken, `รอบที่ ${round + 1}`).toHaveLength(1);
    }
  });

  // บั๊กที่เจอ: insert ที่ชนกันพร้อมกันใน gist exclusion constraint อาจได้ deadlock (40P01)
  // แทน 23P01 เพราะต่างฝ่ายต่างรอ transaction ของอีกฝ่าย ต้องไม่หลุดออกมาเป็น error
  it("ANY ยิงพร้อมกัน 20 คำขอแย่ง resource 2 ตัว ไม่มี deadlock หลุดออกมา สำเร็จ 2 ที่เหลือ SLOT_TAKEN (25 รอบติด)", async () => {
    for (let round = 0; round < 25; round++) {
      const startsAt = at(addDays(MON, round), "15:00").toISOString();
      const settled = await Promise.allSettled(
        Array.from({ length: 20 }, () =>
          createBooking(deps, input({ resourceId: "ANY", startsAt })),
        ),
      );
      const errors = settled.flatMap((s) => (s.status === "rejected" ? [String(s.reason)] : []));
      expect(errors, `รอบที่ ${round + 1}`).toEqual([]);

      const results = settled.flatMap((s) => (s.status === "fulfilled" ? [s.value] : []));
      expect(
        results.filter((r) => r.ok),
        `รอบที่ ${round + 1}`,
      ).toHaveLength(2);
      expect(
        results.filter((r) => !r.ok && r.code === "SLOT_TAKEN"),
        `รอบที่ ${round + 1}`,
      ).toHaveLength(18);
    }
  });
});
