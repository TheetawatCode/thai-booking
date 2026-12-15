import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { createPrismaClient } from "@/server/db";
import { isExclusionViolation } from "@/server/booking";

import { MON, at, createSalon, resetDatabase, type SalonFixture } from "./helpers/fixtures";

// เทสต์ชั้นฐานข้อมูลล้วน: ยิง SQL ตรงโดยไม่ผ่าน service เพื่อพิสูจน์ว่า constraint กันได้เอง
const prisma = createPrismaClient();
let salon: SalonFixture;
let customerId: string;
let seq = 0;

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetDatabase(prisma);
  salon = await createSalon(prisma);
  const c = await prisma.customer.create({
    data: { tenantId: salon.tenantId, name: "คุณทดสอบ", phone: "0815550000" },
  });
  customerId = c.id;
});

function insertRaw(opts: {
  resourceId?: string;
  start: Date;
  end: Date;
  blockedEnd?: Date;
  status?: string;
}) {
  seq += 1;
  const blockedEnd = opts.blockedEnd ?? opts.end;
  return prisma.$executeRaw`
    INSERT INTO "Booking" ("tenantId", "resourceId", "serviceId", "customerId", "contactName", "contactPhone", "startsAt", "endsAt",
      "blockedRange", "status", "manageTokenHash", "createdVia")
    VALUES (${salon.tenantId}::uuid, ${opts.resourceId ?? salon.resourceIds[0]}::uuid,
      ${salon.serviceId}::uuid, ${customerId}::uuid, 'คุณทดสอบ', '0815550000', ${opts.start}, ${opts.end},
      tstzrange(${opts.start}::timestamptz, ${blockedEnd}::timestamptz, '[)'),
      ${opts.status ?? "CONFIRMED"}::"BookingStatus", ${`hash-${seq}`}, 'CUSTOMER')`;
}

async function expectRejected(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error, "ควรถูกปฏิเสธด้วย 23P01").not.toBeNull();
  expect(isExclusionViolation(error)).toBe(true);
}

describe("exclusion constraint booking_no_overlap", () => {
  it("มี constraint booking_no_overlap แบบ EXCLUDE อยู่ในตาราง Booking", async () => {
    const rows = await prisma.$queryRaw<{ def: string }[]>`
      SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
      WHERE conname = 'booking_no_overlap' AND contype = 'x'`;
    expect(rows).toHaveLength(1);
    expect(rows[0].def).toContain(`"resourceId" WITH =`);
    expect(rows[0].def).toContain(`"blockedRange" WITH &&`);
    expect(rows[0].def).toMatch(/PENDING.*CONFIRMED/);
  });

  it("นัดของ resource เดียวกันที่เวลาเหลื่อมกันถูกปฏิเสธด้วย 23P01", async () => {
    await insertRaw({ start: at(MON, "13:00"), end: at(MON, "14:00") });
    await expectRejected(insertRaw({ start: at(MON, "13:30"), end: at(MON, "14:30") }));
  });

  it("buffer หลังนัดก็บังช่วงเวลาด้วย", async () => {
    await insertRaw({
      start: at(MON, "13:00"),
      end: at(MON, "14:00"),
      blockedEnd: at(MON, "14:15"),
    });
    await expectRejected(insertRaw({ start: at(MON, "14:00"), end: at(MON, "15:00") }));
  });

  it("นัดที่จบ 11:00 ไม่ชนกับนัดที่เริ่ม 11:00", async () => {
    await insertRaw({ start: at(MON, "10:00"), end: at(MON, "11:00") });
    await expect(insertRaw({ start: at(MON, "11:00"), end: at(MON, "12:00") })).resolves.toBe(1);
  });

  it("resource คนละตัวจองเวลาเดียวกันได้", async () => {
    await insertRaw({ start: at(MON, "13:00"), end: at(MON, "14:00") });
    await expect(
      insertRaw({
        resourceId: salon.resourceIds[1],
        start: at(MON, "13:00"),
        end: at(MON, "14:00"),
      }),
    ).resolves.toBe(1);
  });

  it.each(["CANCELLED", "COMPLETED", "NO_SHOW"])("นัดที่เป็น %s ไม่บังช่วงเวลา", async (status) => {
    await insertRaw({ start: at(MON, "13:00"), end: at(MON, "14:00"), status });
    await expect(insertRaw({ start: at(MON, "13:00"), end: at(MON, "14:00") })).resolves.toBe(1);
  });

  it("นัด PENDING บังช่วงเวลาเหมือน CONFIRMED", async () => {
    await insertRaw({ start: at(MON, "13:00"), end: at(MON, "14:00"), status: "PENDING" });
    await expectRejected(insertRaw({ start: at(MON, "13:00"), end: at(MON, "14:00") }));
  });

  it("เปลี่ยนนัดที่ยกเลิกแล้วกลับเป็น CONFIRMED ทับนัดอื่นไม่ได้", async () => {
    await insertRaw({ start: at(MON, "13:00"), end: at(MON, "14:00"), status: "CANCELLED" });
    await insertRaw({ start: at(MON, "13:00"), end: at(MON, "14:00") });
    await expectRejected(
      prisma.$executeRaw`UPDATE "Booking" SET status = 'CONFIRMED' WHERE status = 'CANCELLED'`,
    );
  });

  it("blockedRange ต้องเริ่มที่ startsAt และไม่สั้นกว่า endsAt (check constraint)", async () => {
    await expect(
      insertRaw({ start: at(MON, "13:00"), end: at(MON, "14:00"), blockedEnd: at(MON, "13:30") }),
    ).rejects.toThrow(/booking_range_consistent/);
  });
});
