/**
 * action ของนัดฝั่งหลังบ้าน: tenantId มาจาก StaffContext (Membership) เท่านั้น
 * ใช้ service เดิมของ M2/M5 ทั้งหมด (เครื่องสถานะ, exclusion constraint, outbox) จึงได้กฎเดียวกับฝั่งลูกค้า
 * ต่างกันที่ actor = STAFF ซึ่งข้าม cutoff และ lead time แต่ไม่ข้ามเครื่องสถานะหรือกันจองซ้อน
 */
import { canReschedule } from "@/domain/booking";
import { availableActions, canStaffReschedule, type ActionState } from "@/domain/admin";
import type { BookingStatus } from "@/domain/booking";
import {
  createBooking,
  getStaffRescheduleAvailability as staffAvailability,
  rescheduleBooking,
  transitionStatus,
  parseBookingPolicy,
  type BookingDeps,
  type CreateBookingInput,
  type CreateBookingResult,
  type RescheduleBookingResult,
  type TransitionStatusInput,
  type TransitionStatusResult,
} from "@/server/booking";
import type { RescheduleAvailabilityResult } from "@/server/booking/service";

import { authorize, type Forbidden, type StaffContext } from "./access";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOT_FOUND = { ok: false, code: "NOT_FOUND" } as const;

const ref = (ctx: StaffContext, bookingId: string) =>
  ({ by: "staff", tenantId: ctx.tenantId, bookingId }) as const;

export async function staffTransition(
  deps: BookingDeps,
  ctx: StaffContext,
  bookingId: string,
  input: TransitionStatusInput,
): Promise<TransitionStatusResult | Forbidden> {
  const denied = authorize(ctx, "booking.transition");
  if (denied) return denied;
  return transitionStatus(deps, ref(ctx, bookingId), input);
}

export async function staffReschedule(
  deps: BookingDeps,
  ctx: StaffContext,
  bookingId: string,
  input: { newStartsAt: string; expectedVersion: number },
): Promise<RescheduleBookingResult | Forbidden> {
  const denied = authorize(ctx, "booking.reschedule");
  if (denied) return denied;
  return rescheduleBooking(deps, ref(ctx, bookingId), input);
}

export async function getStaffRescheduleAvailability(
  deps: BookingDeps,
  ctx: StaffContext,
  bookingId: string,
): Promise<RescheduleAvailabilityResult | Forbidden> {
  const denied = authorize(ctx, "booking.reschedule");
  if (denied) return denied;
  return staffAvailability(deps, ref(ctx, bookingId));
}

export type StaffCreateInput = Omit<CreateBookingInput, "tenantSlug">;

/** สร้างนัดแทนลูกค้า: ร้านมาจาก Membership (ค่า tenantSlug ที่แอบส่งมาถูกทับ) แล้วใช้ createBooking เดิม */
export async function staffCreateBooking(
  deps: BookingDeps,
  ctx: StaffContext,
  input: StaffCreateInput,
): Promise<CreateBookingResult | Forbidden> {
  const denied = authorize(ctx, "booking.create");
  if (denied) return denied;
  const tenant = await deps.prisma.tenant.findUnique({
    where: { id: ctx.tenantId },
    select: { slug: true },
  });
  if (!tenant) return NOT_FOUND;
  return createBooking(deps, { ...input, tenantSlug: tenant.slug }, { actor: "STAFF" });
}

export interface BookingEventView {
  id: string;
  type: "CREATED" | "RESCHEDULED" | "STATUS_CHANGED";
  fromStatus: BookingStatus | null;
  toStatus: BookingStatus | null;
  actor: "CUSTOMER" | "STAFF" | "SYSTEM";
  at: Date;
  meta: unknown;
}

export interface BookingDetail {
  id: string;
  status: BookingStatus;
  startsAt: Date;
  endsAt: Date;
  /** ใช้เป็น expectedVersion ตอนเปลี่ยนสถานะ/เลื่อน */
  version: number;
  rescheduleCount: number;
  createdVia: "CUSTOMER" | "ADMIN";
  serviceName: string;
  resourceName: string;
  resourceLabel: string;
  durationMin: number;
  totalPriceSatang: number | null;
  optionLabels: string[];
  customerNote: string | null;
  contactName: string;
  contactPhone: string;
  contactEmail: string | null;
  lineLinked: boolean;
  actions: ActionState[];
  canReschedule: boolean;
  /** ข้อความไทยบอกว่าทำไมเลื่อนไม่ได้ (เมื่อ canReschedule = false) */
  rescheduleBlockedMessage: string | null;
}

export type BookingDetailResult =
  | { ok: true; booking: BookingDetail; events: BookingEventView[] }
  | { ok: false; code: "NOT_FOUND" }
  | Forbidden;

export async function getBookingDetail(
  deps: BookingDeps,
  ctx: StaffContext,
  bookingId: string,
): Promise<BookingDetailResult> {
  const denied = authorize(ctx, "booking.view");
  if (denied) return denied;
  if (!UUID.test(bookingId)) return NOT_FOUND;
  // กรองด้วย tenantId จาก Membership เสมอ (CLAUDE.md กฎข้อ 3)
  const row = await deps.prisma.booking.findFirst({
    where: { id: bookingId, tenantId: ctx.tenantId },
    include: {
      tenant: { select: { bookingPolicy: true, resourceLabel: true } },
      service: { select: { name: true } },
      resource: { select: { name: true } },
      events: { orderBy: [{ at: "asc" }, { id: "asc" }] },
    },
  });
  if (!row) return NOT_FOUND;

  const now = deps.clock.now();
  const policy = parseBookingPolicy(row.tenant.bookingPolicy);
  const reschedule = canReschedule(row, policy, now, { actor: "STAFF" });
  const snapshot = row.options as {
    durationMin?: number;
    totalPriceSatang?: number | null;
    items?: { label: string }[];
  };
  return {
    ok: true,
    booking: {
      id: row.id,
      status: row.status,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      version: row.version,
      rescheduleCount: row.rescheduleCount,
      createdVia: row.createdVia,
      serviceName: row.service.name,
      resourceName: row.resource.name,
      resourceLabel: row.tenant.resourceLabel,
      durationMin:
        snapshot.durationMin ??
        Math.round((row.endsAt.getTime() - row.startsAt.getTime()) / 60_000),
      totalPriceSatang: snapshot.totalPriceSatang ?? null,
      optionLabels: (snapshot.items ?? []).map((o) => o.label),
      customerNote: row.customerNote,
      contactName: row.contactName,
      contactPhone: row.contactPhone,
      contactEmail: row.contactEmail,
      lineLinked: row.contactLineUserId !== null,
      actions: availableActions(row.status, row.startsAt, now),
      canReschedule: canStaffReschedule(row.status) && reschedule.ok,
      rescheduleBlockedMessage: reschedule.ok
        ? null
        : reschedule.reason === "LIMIT_REACHED"
          ? `เลื่อนนัดครบ ${policy.maxReschedules} ครั้งตามที่ร้านตั้งไว้แล้ว`
          : "นัดนี้เลื่อนไม่ได้เพราะไม่ได้อยู่ในสถานะรอยืนยันหรือยืนยันแล้ว",
    },
    events: row.events.map((e) => ({
      id: e.id,
      type: e.type,
      fromStatus: e.fromStatus,
      toStatus: e.toStatus,
      actor: e.actor,
      at: e.at,
      meta: e.meta,
    })),
  };
}
