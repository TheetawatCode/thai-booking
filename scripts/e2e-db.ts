/**
 * ตัวช่วยฐานข้อมูลสำหรับ E2E (รันด้วย `pnpm exec tsx scripts/e2e-db.ts <คำสั่ง>`)
 * Playwright โหลด TS แบบ CommonJS แต่ Prisma client เป็น ESM จึงแยกเป็นสคริปต์ให้เทสต์เรียกผ่าน execFileSync
 *
 *  cleanup                      ล้างทุกอย่างที่ E2E สร้างไว้ (นัดของลูกค้า “คุณทดสอบ…” + งานแจ้งเตือน/ข้อความ/ประวัติของนัดนั้น)
 *  create <slug> days:<N>       สร้างนัดที่ N วันข้างหน้า (ช่วงบ่ายของวันนั้น)  → JSON { token, bookingId }
 *  create <slug> minutes:<M>    สร้างนัดที่อีก M นาทีข้างหน้า (ใช้ทำเคส “เลย cutoff” ที่ผ่านหน้าจองปกติไม่ได้เพราะ minLead)
 *  create <slug> <when> pending สร้างนัดสถานะ PENDING (ร้านที่ต้องรอ staff ยืนยัน) แทน CONFIRMED
 *  dispatch                     ส่งงานแจ้งเตือนที่ถึงเวลาด้วย sender แบบ mock (ให้ข้อความขึ้นในกล่องข้อความหลังบ้าน)
 *  fail <token> [error]         เพิ่มงานอีเมลที่ FAILED ให้นัดนั้น (ดูหน้างานแจ้งเตือนที่ล้มเหลว)
 *  inspect <token>              สถานะนัดและงานแจ้งเตือน → JSON
 *
 * ทุกนัดที่สร้างใช้ชื่อ “คุณทดสอบ …” เพื่อให้ cleanup หาเจอ และไม่แตะข้อมูล seed
 */
import "dotenv/config";

import { bookingQuote } from "../src/domain/booking";
import { bangkokDateKey, addDays, instantAt } from "../src/domain/time";
import { isExclusionViolation } from "../src/server/booking/errors";
import { findOrCreateCustomer, insertBooking } from "../src/server/booking/repository";
import { deriveManageToken, hashManageToken } from "../src/server/booking/token";
import { createPrismaClient } from "../src/server/db";
import { createMockSender, dispatchDueJobs } from "../src/server/notification";

/** ชื่อลูกค้าของนัดที่ E2E สร้างทุกนัดขึ้นต้นด้วยคำนี้ (ทั้งที่จองผ่านหน้าเว็บและผ่านสคริปต์นี้) */
export const E2E_NAME_PREFIX = "คุณทดสอบ";
const MIN = 60_000;

const prisma = createPrismaClient();

async function cleanup() {
  const like = `${E2E_NAME_PREFIX}%`;
  // ลบตามลำดับ FK: ข้อความจำลอง → งานแจ้งเตือน → ประวัตินัด → นัด → ลูกค้าที่ไม่มีนัดเหลือ
  await prisma.$transaction(async (tx) => {
    const ids = (
      await tx.booking.findMany({
        where: { contactName: { startsWith: E2E_NAME_PREFIX } },
        select: { id: true },
      })
    ).map((b) => b.id);
    await tx.mockMessage.deleteMany({ where: { bookingId: { in: ids } } });
    await tx.notificationJob.deleteMany({ where: { bookingId: { in: ids } } });
    await tx.bookingEvent.deleteMany({ where: { bookingId: { in: ids } } });
    await tx.booking.deleteMany({ where: { id: { in: ids } } });
    await tx.$executeRaw`DELETE FROM "Customer" c WHERE c."name" LIKE ${like}
      AND NOT EXISTS (SELECT 1 FROM "Booking" b WHERE b."customerId" = c.id)`;
    console.log(JSON.stringify({ removedBookings: ids.length }));
  });
}

async function create(slug: string, when: string, pending: boolean) {
  const [kind, raw] = when.split(":");
  const amount = Number(raw);
  if (!Number.isFinite(amount) || (kind !== "days" && kind !== "minutes")) {
    throw new Error("รูปแบบเวลาต้องเป็น days:<N> หรือ minutes:<M>");
  }
  const tenant = await prisma.tenant.findUniqueOrThrow({ where: { slug } });
  const service = await prisma.service.findFirstOrThrow({
    where: { tenantId: tenant.id, isActive: true },
    orderBy: { name: "asc" },
    include: { options: true, resources: { include: { resource: true } } },
  });
  // ใช้ resource คนท้ายสุดก่อน เพื่อไม่ไปชนช่วงที่เทสต์จองผ่านหน้าเว็บ (ซึ่งเริ่มจากคนแรกๆ)
  const resources = service.resources
    .map((r) => r.resource)
    .filter((r) => r.isActive)
    .toSorted((a, b) => b.sortOrder - a.sortOrder);

  const now = new Date();
  const base =
    kind === "minutes"
      ? new Date(Math.floor((now.getTime() + amount * MIN) / MIN) * MIN)
      : instantAt(
          addDays(bangkokDateKey(now), amount),
          tenant.slug === "court-one" ? "18:00" : "11:00",
        );

  const quote = bookingQuote(
    {
      durationMin: service.durationMin,
      priceSatang: service.priceSatang,
      mode: service.mode,
      slotStepMin: service.slotStepMin,
    },
    [],
    1,
  );
  const stepMin = kind === "minutes" ? 5 : 60;
  for (let attempt = 0; attempt < 40; attempt++) {
    const startsAt = new Date(base.getTime() + attempt * stepMin * MIN);
    const endsAt = new Date(startsAt.getTime() + quote.durationMin * MIN);
    const blockedUntil = new Date(endsAt.getTime() + service.bufferAfterMin * MIN);
    for (const resource of resources) {
      const bookingId = crypto.randomUUID();
      const token = deriveManageToken(bookingId);
      try {
        await prisma.$transaction(async (tx) => {
          const customerId = await findOrCreateCustomer(tx, tenant.id, {
            name: `${E2E_NAME_PREFIX} สคริปต์`,
            phone: "0815550199",
          });
          await insertBooking(tx, {
            id: bookingId,
            tenantId: tenant.id,
            resourceId: resource.id,
            serviceId: service.id,
            customerId,
            contact: {
              name: `${E2E_NAME_PREFIX} สคริปต์`,
              phone: "0815550199",
              email: "test@example.com",
            },
            customerNote: null,
            options: {
              slots: 1,
              durationMin: quote.durationMin,
              totalPriceSatang: quote.totalPriceSatang,
              items: [],
            },
            startsAt,
            endsAt,
            blockedUntil,
            status: pending ? "PENDING" : "CONFIRMED",
            manageTokenHash: hashManageToken(token),
            createdVia: "CUSTOMER",
            now,
          });
        });
        console.log(JSON.stringify({ token, bookingId, startsAt: startsAt.toISOString() }));
        return;
      } catch (error) {
        if (!isExclusionViolation(error)) throw error;
      }
    }
  }
  throw new Error("หาช่วงเวลาว่างสำหรับสร้างนัดทดสอบไม่ได้");
}

async function inspect(token: string) {
  const booking = await prisma.booking.findFirstOrThrow({
    where: { manageTokenHash: hashManageToken(token) },
  });
  const jobs = await prisma.notificationJob.findMany({
    where: { bookingId: booking.id },
    orderBy: [{ sendAt: "asc" }, { template: "asc" }, { channel: "asc" }],
  });
  console.log(
    JSON.stringify({
      booking: {
        status: booking.status,
        startsAt: booking.startsAt.toISOString(),
        rescheduleCount: booking.rescheduleCount,
        version: booking.version,
        contactLineUserId: booking.contactLineUserId,
        customerNote: booking.customerNote,
      },
      jobs: jobs.map((j) => ({
        template: j.template,
        channel: j.channel,
        status: j.status,
        sendAt: j.sendAt.toISOString(),
      })),
    }),
  );
}

async function dispatch() {
  const mock = createMockSender(prisma);
  const summary = await dispatchDueJobs({
    prisma,
    clock: { now: () => new Date() },
    senders: { EMAIL: mock, LINE: mock },
    baseUrl: "http://localhost:3100",
  });
  console.log(JSON.stringify(summary));
}

async function fail(token: string, error: string) {
  const booking = await prisma.booking.findFirstOrThrow({
    where: { manageTokenHash: hashManageToken(token) },
  });
  const job = await prisma.notificationJob.create({
    data: {
      tenantId: booking.tenantId,
      bookingId: booking.id,
      channel: "EMAIL",
      template: "BOOKED",
      sendAt: new Date(),
      status: "FAILED",
      attempts: 5,
      lastError: error,
      idempotencyKey: `e2e-fail:${booking.id}`,
    },
  });
  console.log(JSON.stringify({ jobId: job.id }));
}

async function main() {
  const [command, a, b, c] = process.argv.slice(2);
  if (command === "cleanup") await cleanup();
  else if (command === "create" && a && b) await create(a, b, c === "pending");
  else if (command === "inspect" && a) await inspect(a);
  else if (command === "dispatch") await dispatch();
  else if (command === "fail" && a) await fail(a, b ?? "RESEND_HTTP_500");
  else {
    throw new Error(
      "คำสั่ง: cleanup | create <slug> days:<N>|minutes:<M> [pending] | inspect <token> | dispatch | fail <token>",
    );
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
