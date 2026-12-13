/**
 * การเขียนตาราง Booking ที่ต้องแตะ blockedRange (tstzrange) ซึ่ง Prisma client เขียนไม่ได้
 * ทุกคำสั่งกรองด้วย tenantId และปล่อยให้ booking_no_overlap ตัดสินเรื่องจองซ้อน
 */
import type { BookingStatus } from "@/domain/booking";
import type { Prisma } from "@/generated/prisma/client";

import type { BookingView } from "./types";

type Tx = Prisma.TransactionClient;

interface BookingRow {
  id: string;
  tenantId: string;
  resourceId: string;
  serviceId: string;
  customerId: string;
  startsAt: Date;
  endsAt: Date;
  status: BookingStatus;
  rescheduleCount: number;
  version: number;
}

function toView(row: BookingRow): BookingView {
  return {
    id: row.id,
    tenantId: row.tenantId,
    resourceId: row.resourceId,
    serviceId: row.serviceId,
    customerId: row.customerId,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    status: row.status,
    rescheduleCount: row.rescheduleCount,
    version: row.version,
  };
}

export async function upsertCustomer(
  tx: Tx,
  tenantId: string,
  customer: { name: string; phone: string; email?: string | undefined },
): Promise<string> {
  const [row] = await tx.$queryRaw<{ id: string }[]>`
    INSERT INTO "Customer" ("tenantId", "name", "phone", "email")
    VALUES (${tenantId}::uuid, ${customer.name}, ${customer.phone}, ${customer.email ?? null})
    ON CONFLICT ("tenantId", "phone") DO UPDATE
      SET "name" = EXCLUDED."name", "email" = COALESCE(EXCLUDED."email", "Customer"."email")
    RETURNING id`;
  return row.id;
}

export interface InsertBooking {
  tenantId: string;
  resourceId: string;
  serviceId: string;
  customerId: string;
  options: unknown;
  startsAt: Date;
  endsAt: Date;
  /** endsAt + buffer */
  blockedUntil: Date;
  status: BookingStatus;
  manageTokenHash: string;
  createdVia: "CUSTOMER" | "ADMIN";
  now: Date;
}

/** INSERT นัด ถ้าชนนัดอื่น Postgres จะโยน 23P01 */
export async function insertBooking(tx: Tx, b: InsertBooking): Promise<BookingView> {
  const [row] = await tx.$queryRaw<BookingRow[]>`
    INSERT INTO "Booking" ("tenantId", "resourceId", "serviceId", "customerId", "options",
      "startsAt", "endsAt", "blockedRange", "status", "manageTokenHash", "createdVia",
      "createdAt", "updatedAt")
    VALUES (${b.tenantId}::uuid, ${b.resourceId}::uuid, ${b.serviceId}::uuid, ${b.customerId}::uuid,
      ${JSON.stringify(b.options)}::jsonb, ${b.startsAt}, ${b.endsAt},
      tstzrange(${b.startsAt}::timestamptz, ${b.blockedUntil}::timestamptz, '[)'),
      ${b.status}::"BookingStatus", ${b.manageTokenHash}, ${b.createdVia}::"BookingCreatedVia",
      ${b.now}, ${b.now})
    RETURNING id, "tenantId", "resourceId", "serviceId", "customerId", "startsAt", "endsAt",
      status, "rescheduleCount", version`;
  return toView(row);
}

/**
 * เลื่อนนัดแบบ optimistic locking: สำเร็จเมื่อ version ยังเท่าเดิมและนัดยังมีผลอยู่
 * คืน null ถ้า version ไม่ตรง ถ้าชนนัดอื่น Postgres จะโยน 23P01
 */
export async function rescheduleRow(
  tx: Tx,
  args: {
    tenantId: string;
    bookingId: string;
    expectedVersion: number;
    startsAt: Date;
    endsAt: Date;
    blockedUntil: Date;
    now: Date;
  },
): Promise<BookingView | null> {
  const rows = await tx.$queryRaw<BookingRow[]>`
    UPDATE "Booking" SET
      "startsAt" = ${args.startsAt},
      "endsAt" = ${args.endsAt},
      "blockedRange" = tstzrange(${args.startsAt}::timestamptz, ${args.blockedUntil}::timestamptz, '[)'),
      "rescheduleCount" = "rescheduleCount" + 1,
      version = version + 1,
      "updatedAt" = ${args.now}
    WHERE id = ${args.bookingId}::uuid
      AND "tenantId" = ${args.tenantId}::uuid
      AND version = ${args.expectedVersion}
      AND status IN ('PENDING', 'CONFIRMED')
    RETURNING id, "tenantId", "resourceId", "serviceId", "customerId", "startsAt", "endsAt",
      status, "rescheduleCount", version`;
  return rows[0] ? toView(rows[0]) : null;
}

/** เปลี่ยนสถานะแบบ optimistic locking คืน null ถ้า version ไม่ตรง */
export async function updateStatusRow(
  tx: Tx,
  args: {
    tenantId: string;
    bookingId: string;
    expectedVersion: number;
    to: BookingStatus;
    now: Date;
  },
): Promise<BookingView | null> {
  const rows = await tx.$queryRaw<BookingRow[]>`
    UPDATE "Booking" SET status = ${args.to}::"BookingStatus", version = version + 1,
      "updatedAt" = ${args.now}
    WHERE id = ${args.bookingId}::uuid
      AND "tenantId" = ${args.tenantId}::uuid
      AND version = ${args.expectedVersion}
    RETURNING id, "tenantId", "resourceId", "serviceId", "customerId", "startsAt", "endsAt",
      status, "rescheduleCount", version`;
  return rows[0] ? toView(rows[0]) : null;
}

/** namespace ของ advisory lock ที่ใช้กับ resource (กันชนกับ advisory lock อื่นในอนาคต) */
const RESOURCE_LOCK_NAMESPACE = 7201;

/**
 * ล็อก resource ไว้จนจบ transaction ก่อนเขียนนัด เพื่อให้คำขอที่แย่ง resource เดียวกันเข้าคิวทีละราย
 * ไม่ใช่ตัวกันจองซ้อน (ตัวกันคือ booking_no_overlap) แต่กัน deadlock ที่เกิดเมื่อ insert ที่ชนกัน
 * ใน gist exclusion constraint ต่างฝ่ายต่างรอ tuple ที่ยังไม่ commit ของอีกฝ่าย
 */
export async function lockResource(tx: Tx, resourceId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${RESOURCE_LOCK_NAMESPACE}::int, hashtext(${resourceId}))`;
}
