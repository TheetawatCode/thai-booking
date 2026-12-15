import { createFakeClock, instantAt, type FakeClock } from "@/domain/time";
import type { PrismaClient } from "@/generated/prisma/client";
import type { BookingPolicyInput } from "@/server/booking";

/** ล้างทุกตารางของแอป (ฐานข้อมูลเทสต์เท่านั้น) */
export async function resetDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.$executeRawUnsafe(`
    TRUNCATE "Tenant", "StaffUser", "Resource", "Service", "ServiceOption", "ResourceService",
      "WorkingHours", "TimeOff", "Customer", "Booking", "BookingEvent", "NotificationJob", "MockMessage",
      "Membership" CASCADE`);
}

export const DEFAULT_POLICY: BookingPolicyInput = {
  slotIntervalMin: 30,
  minLeadMin: 120,
  maxAdvanceDays: 30,
  cancelCutoffMin: 180,
  rescheduleCutoffMin: 180,
  maxReschedules: 2,
  autoConfirm: true,
  allowAnyResource: true,
  bufferMayExceedClose: true,
};

/** 11 ม.ค. 2570 (ค.ศ. 2027) เป็นวันจันทร์ */
export const MON = "2027-01-11";
export const TUE = "2027-01-12";
export const at = (date: string, hm: string) => instantAt(date, hm);

/** นาฬิกาจำลองเริ่มที่ อา. 10 ม.ค. 2570 10:00 เวลาไทย (ก่อนวันนัดหนึ่งวัน) */
export function fakeClock(): FakeClock {
  return createFakeClock("2027-01-10T03:00:00Z");
}

export interface SalonFixture {
  tenantId: string;
  slug: string;
  resourceIds: [string, string];
  /** ตัดผม 60 นาที + buffer 15 นาที ทำได้ทั้งสองช่าง */
  serviceId: string;
  /** ตัวเลือก VARIANT ผมยาว +30 นาที */
  longHairOptionId: string;
}

/** ร้านทดสอบ: เปิดทุกวัน 10:00–20:00 มีช่าง 2 คน */
export async function createSalon(
  prisma: PrismaClient,
  slug = "test-salon",
  policy: Partial<BookingPolicyInput> = {},
): Promise<SalonFixture> {
  const tenant = await prisma.tenant.create({
    data: {
      slug,
      name: `ร้านทดสอบ ${slug}`,
      themeKey: "B",
      resourceLabel: "ช่าง",
      bookingPolicy: { ...DEFAULT_POLICY, ...policy },
    },
  });
  const r1 = await prisma.resource.create({
    data: { tenantId: tenant.id, name: "ช่างเอ", kind: "PERSON", sortOrder: 0 },
  });
  const r2 = await prisma.resource.create({
    data: { tenantId: tenant.id, name: "ช่างบี", kind: "PERSON", sortOrder: 1 },
  });
  const service = await prisma.service.create({
    data: {
      tenantId: tenant.id,
      name: "ตัดผมชาย",
      durationMin: 60,
      bufferAfterMin: 15,
      priceSatang: 30000,
      options: { create: [{ label: "ผมยาว", extraDurationMin: 30, kind: "VARIANT" }] },
      resources: { create: [{ resourceId: r1.id }, { resourceId: r2.id }] },
    },
    include: { options: true },
  });
  await prisma.workingHours.createMany({
    data: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
      tenantId: tenant.id,
      weekday,
      opensAt: "10:00",
      closesAt: "20:00",
    })),
  });
  return {
    tenantId: tenant.id,
    slug,
    resourceIds: [r1.id, r2.id],
    serviceId: service.id,
    longHairOptionId: service.options[0].id,
  };
}

let phoneSeq = 0;
/** เบอร์สมมติรูปแบบ 08X-555-XXXX ไม่ซ้ำกันในแต่ละการเรียก */
export function fakePhone(): string {
  phoneSeq = (phoneSeq + 1) % 10_000;
  return `081555${String(phoneSeq).padStart(4, "0")}`;
}

export function customer(name = "คุณทดสอบ") {
  return { name, phone: fakePhone(), email: "test@example.com" };
}

/** ตั้งสถานะนัดตรงๆ ในฐานข้อมูล (ใช้เตรียมข้อมูลในเทสต์เท่านั้น) */
export async function forceStatus(
  prisma: PrismaClient,
  bookingId: string,
  status: "PENDING" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "NO_SHOW",
): Promise<void> {
  await prisma.booking.update({ where: { id: bookingId }, data: { status } });
}
