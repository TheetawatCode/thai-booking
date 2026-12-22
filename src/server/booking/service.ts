/**
 * Booking services (Spec §7, §8): ทุกการเปลี่ยนนัดบันทึก BookingEvent ใน transaction เดียวกัน
 * ด่านกันจองซ้อนสุดท้ายคือ exclusion constraint booking_no_overlap ส่วนการเช็กในโค้ดเป็นแค่ด่านแรก
 */
import { createHash, randomUUID } from "node:crypto";

import {
  bookingQuote,
  buildBookingIcs,
  canCancel,
  canReschedule,
  normalizeNote,
  orderAnyCandidates,
  policyReasonMessage,
  staffSlotPolicy,
  type PolicyReason,
  type PolicyResult,
  transition,
  type BookingAction,
  type BookingStatus,
} from "@/domain/booking";
import { planNotifications, type NotificationEvent } from "@/domain/notification";
import { bangkokDateKey, type SlotOption } from "@/domain/time";
import type { Prisma } from "@/generated/prisma/client";

import {
  checkSlot,
  findAlternatives,
  listDays,
  type DayAvailability,
  type ServiceContext,
  type SlotRequest,
} from "./availability";
import { isDeadlock, isExclusionViolation } from "./errors";
import {
  cancelBookingSchema,
  createBookingSchema,
  invalidInput,
  rescheduleBookingSchema,
  transitionStatusSchema,
  type CancelBookingInput,
  type CreateBookingInput,
  type RescheduleBookingInput,
  type TransitionStatusInput,
} from "./input";
import { pickOptions } from "./options";
import { parseBookingPolicy } from "./policy-schema";
import {
  findOrCreateCustomer,
  insertBooking,
  lockResource,
  rescheduleRow,
  updateStatusRow,
} from "./repository";
import { applyNotificationPlan } from "../notification/enqueue";
import {
  MANAGE_TOKEN_TTL_AFTER_END_MS,
  deriveManageToken,
  hashManageToken,
  verifyManageToken,
} from "./token";
import type {
  BookingDeps,
  BookingRef,
  CancelBookingResult,
  CreateBookingResult,
  Failure,
  RescheduleBookingResult,
  StaffBookingRef,
  TransitionStatusResult,
} from "./types";

const MIN = 60_000;
/** pool ของ pg มีจำกัด คำขอที่ยิงพร้อมกันอาจต้องรอ connection นานกว่าค่าเริ่มต้น 2 วินาที */
const TX_OPTIONS = { maxWait: 10_000, timeout: 15_000 } as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

const NOT_FOUND = { ok: false, code: "NOT_FOUND" } as const;
/** จำนวนครั้งสูงสุดที่ลอง transaction ใหม่เมื่อถูกเลือกเป็นเหยื่อ deadlock */
const DEADLOCK_ATTEMPTS = 5;

/** รัน transaction และลองใหม่เมื่อเป็นเหยื่อ deadlock (ดู isDeadlock) error อื่นโยนต่อทันที */
async function runTx<T>(
  prisma: BookingDeps["prisma"],
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await prisma.$transaction(fn, TX_OPTIONS);
    } catch (error) {
      if (!isDeadlock(error) || attempt >= DEADLOCK_ATTEMPTS) throw error;
    }
  }
}

/** snapshot ของตัวเลือกที่เก็บใน Booking.options */
interface OptionsSnapshot {
  slots: number;
  /** ระยะเวลารวมของนัด (นาที) ตอนจอง ไม่รวม buffer */
  durationMin: number;
  /** ราคารวมเป็นสตางค์ตอนจอง null = บริการไม่แสดงราคา */
  totalPriceSatang: number | null;
  items: {
    id: string;
    label: string;
    kind: SlotOption["kind"];
    extraDurationMin: number;
    priceDeltaSatang: number;
  }[];
}

type Actor = "CUSTOMER" | "STAFF";

export async function loadServiceContext(
  prisma: BookingDeps["prisma"],
  tenant: { id: string; timezone: string; bookingPolicy: unknown },
  serviceId: string,
  onlyActive: boolean,
) {
  const service = await prisma.service.findFirst({
    where: { id: serviceId, tenantId: tenant.id, ...(onlyActive ? { isActive: true } : {}) },
    include: { options: true, resources: { include: { resource: true } } },
  });
  if (!service) return null;
  const ctx: ServiceContext = {
    tenantId: tenant.id,
    timezone: tenant.timezone,
    policy: parseBookingPolicy(tenant.bookingPolicy),
    service: {
      id: service.id,
      durationMin: service.durationMin,
      bufferAfterMin: service.bufferAfterMin,
      mode: service.mode,
      slotStepMin: service.slotStepMin,
      maxSlots: service.maxSlots,
    },
    resources: service.resources
      .map((rs) => rs.resource)
      .filter((r) => r.isActive && r.tenantId === tenant.id)
      .toSorted((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id))
      .map((r) => ({ id: r.id, sortOrder: r.sortOrder })),
  };
  return { ctx, options: service.options, priceSatang: service.priceSatang };
}

// ---------------------------------------------------------------------------
// createBooking
// ---------------------------------------------------------------------------

export async function createBooking(
  deps: BookingDeps,
  rawInput: CreateBookingInput,
  opts: { actor?: Actor } = {},
): Promise<CreateBookingResult> {
  const parsed = createBookingSchema.safeParse(rawInput);
  if (!parsed.success) return invalidInput(parsed.error);
  const input = parsed.data;
  const actor = opts.actor ?? "CUSTOMER";
  const { prisma, clock } = deps;

  const tenant = await prisma.tenant.findUnique({ where: { slug: input.tenantSlug } });
  if (!tenant) return NOT_FOUND;
  const loaded = await loadServiceContext(prisma, tenant, input.serviceId, true);
  if (!loaded) return NOT_FOUND;
  // staff สร้างนัดได้ทันที (walk-in) และจองไกลกว่าลูกค้า แต่ยังติดเวลาทำการ วันหยุด และนัดที่มีอยู่
  const ctx: ServiceContext =
    actor === "STAFF" ? { ...loaded.ctx, policy: staffSlotPolicy(loaded.ctx.policy) } : loaded.ctx;

  if (input.resourceId === "ANY") {
    if (!ctx.policy.allowAnyResource) return { ok: false, code: "ANY_NOT_ALLOWED" };
  } else if (!ctx.resources.some((r) => r.id === input.resourceId)) {
    return NOT_FOUND;
  }

  const picked = pickOptions(loaded.options, input.optionIds);
  if (!picked.ok) return picked;
  const items = picked.items;

  const startsAt = new Date(input.startsAt);
  const now = clock.now();
  const req: SlotRequest = { resourceId: input.resourceId, options: items, slots: input.slots };
  const check = await checkSlot(prisma, ctx, req, startsAt, now);
  if (check.kind === "unavailable") return { ok: false, code: "SLOT_UNAVAILABLE" };
  if (check.kind === "taken") return slotTaken(deps, ctx, req, startsAt);

  const candidates =
    input.resourceId === "ANY"
      ? orderAnyCandidates(
          ctx.resources
            .filter((r) => check.resourceIds.includes(r.id))
            .map((r) => ({ ...r, bookingsThatDay: check.bookingsThatDay.get(r.id) ?? 0 })),
        )
      : [input.resourceId];

  // snapshot ราคา/ระยะเวลาคำนวณฝั่งเซิร์ฟเวอร์จากข้อมูลบริการตอนจอง แก้ราคาภายหลังไม่กระทบนัดเดิม
  const quote = bookingQuote(
    {
      durationMin: ctx.service.durationMin,
      priceSatang: loaded.priceSatang,
      mode: ctx.service.mode,
      slotStepMin: ctx.service.slotStepMin ?? null,
    },
    items,
    input.slots,
  );
  const snapshot: OptionsSnapshot = {
    slots: input.slots,
    durationMin: Math.round((check.end.getTime() - startsAt.getTime()) / MIN),
    totalPriceSatang: quote.totalPriceSatang,
    items: items.map((o) => ({
      id: o.id,
      label: o.label,
      kind: o.kind,
      extraDurationMin: o.extraDurationMin,
      priceDeltaSatang: o.priceDeltaSatang,
    })),
  };
  // นัดที่ staff สร้างเองยืนยันทันที ไม่ต้องรอ staff ยืนยันอีกรอบ
  const status: BookingStatus =
    actor === "STAFF" || ctx.policy.autoConfirm ? "CONFIRMED" : "PENDING";
  const blockedUntil = new Date(check.end.getTime() + ctx.service.bufferAfterMin * MIN);

  for (const resourceId of candidates) {
    const bookingId = randomUUID();
    const manageToken = deriveManageToken(bookingId);
    try {
      const booking = await runTx(prisma, async (tx) => {
        await lockResource(tx, resourceId);
        const customerId = await findOrCreateCustomer(tx, ctx.tenantId, input.customer);
        const created = await insertBooking(tx, {
          id: bookingId,
          tenantId: ctx.tenantId,
          resourceId,
          serviceId: ctx.service.id,
          customerId,
          contact: input.customer,
          customerNote: normalizeNote(input.customer.note),
          options: snapshot,
          startsAt,
          endsAt: check.end,
          blockedUntil,
          status,
          manageTokenHash: hashManageToken(manageToken),
          createdVia: actor === "STAFF" ? "ADMIN" : "CUSTOMER",
          now,
        });
        await recordEvent(tx, created.id, {
          type: "CREATED",
          toStatus: status,
          actor,
          at: now,
        });
        await enqueueNotifications(tx, "CREATED", {
          ...created,
          contactEmail: input.customer.email ?? null,
          contactLineUserId: null,
          now,
        });
        return created;
      });
      return { ok: true, booking, manageToken };
    } catch (error) {
      // resource นี้เพิ่งถูกจองตัดหน้า: ลองตัวถัดไป (ANY) หรือจบด้วย SLOT_TAKEN
      if (isExclusionViolation(error)) continue;
      throw error;
    }
  }
  return slotTaken(deps, ctx, req, startsAt);
}

async function slotTaken(
  deps: BookingDeps,
  ctx: ServiceContext,
  req: SlotRequest,
  target: Date,
): Promise<Extract<Failure, { code: "SLOT_TAKEN" }>> {
  const alternatives = await findAlternatives(deps.prisma, ctx, req, target, deps.clock.now());
  return { ok: false, code: "SLOT_TAKEN", alternatives };
}

// ---------------------------------------------------------------------------
// อ้างถึงนัดด้วย token หรือ staff
// ---------------------------------------------------------------------------

export async function findBooking(deps: BookingDeps, ref: BookingRef) {
  const { prisma, clock } = deps;
  if (ref.by === "token") {
    if (!TOKEN.test(ref.token)) return NOT_FOUND;
    const booking = await prisma.booking.findFirst({
      where: { manageTokenHash: hashManageToken(ref.token), tenant: { slug: ref.tenantSlug } },
      include: { tenant: true },
    });
    // hash ตรงแล้วยังตรวจซ้ำว่า token เป็นของนัดนี้ตาม secret ปัจจุบัน (constant-time)
    if (!booking || !verifyManageToken(ref.token, booking.id)) return NOT_FOUND;
    if (clock.now().getTime() > booking.endsAt.getTime() + MANAGE_TOKEN_TTL_AFTER_END_MS) {
      return { ok: false, code: "TOKEN_EXPIRED" } as const;
    }
    return { ok: true, booking, actor: "CUSTOMER" as Actor } as const;
  }
  if (!UUID.test(ref.bookingId) || !UUID.test(ref.tenantId)) return NOT_FOUND;
  const booking = await prisma.booking.findFirst({
    where: { id: ref.bookingId, tenantId: ref.tenantId },
    include: { tenant: true },
  });
  if (!booking) return NOT_FOUND;
  return { ok: true, booking, actor: "STAFF" as Actor } as const;
}

async function versionConflict(deps: BookingDeps, bookingId: string) {
  const current = await deps.prisma.booking.findUniqueOrThrow({
    where: { id: bookingId },
    select: { version: true },
  });
  return { ok: false, code: "VERSION_CONFLICT", currentVersion: current.version } as const;
}

/** สร้าง/ยกเลิกงานแจ้งเตือนใน transaction เดียวกับการเปลี่ยนนัด (Spec §9.2, CLAUDE.md กฎข้อ 4) */
async function enqueueNotifications(
  tx: Prisma.TransactionClient,
  event: NotificationEvent,
  b: {
    id: string;
    tenantId: string;
    startsAt: Date;
    status: BookingStatus;
    contactEmail: string | null;
    contactLineUserId: string | null;
    now: Date;
  },
) {
  const plan = planNotifications({
    event,
    bookingId: b.id,
    startsAt: b.startsAt,
    status: b.status,
    hasEmail: !!b.contactEmail,
    lineLinked: !!b.contactLineUserId,
    now: b.now,
  });
  await applyNotificationPlan(tx, {
    tenantId: b.tenantId,
    bookingId: b.id,
    plan,
    cancelReason: `BOOKING_${event}`,
  });
}

const ACTION_EVENT: Record<BookingAction, NotificationEvent> = {
  confirm: "CONFIRMED",
  cancel: "CANCELLED",
  complete: "COMPLETED",
  no_show: "NO_SHOW",
};

async function recordEvent(
  tx: Prisma.TransactionClient,
  bookingId: string,
  e: {
    type: "CREATED" | "RESCHEDULED" | "STATUS_CHANGED";
    fromStatus?: BookingStatus;
    toStatus?: BookingStatus;
    actor: Actor;
    at: Date;
    meta?: Prisma.InputJsonValue;
  },
) {
  await tx.bookingEvent.create({ data: { bookingId, ...e } });
}

// ---------------------------------------------------------------------------
// rescheduleBooking
// ---------------------------------------------------------------------------

export async function rescheduleBooking(
  deps: BookingDeps,
  ref: BookingRef,
  rawInput: RescheduleBookingInput,
): Promise<RescheduleBookingResult> {
  const parsed = rescheduleBookingSchema.safeParse(rawInput);
  if (!parsed.success) return invalidInput(parsed.error);
  const input = parsed.data;

  const found = await findBooking(deps, ref);
  if (!found.ok) return found;
  const { booking, actor } = found;
  if (booking.version !== input.expectedVersion) return versionConflict(deps, booking.id);

  const now = deps.clock.now();
  const loaded = await loadServiceContext(deps.prisma, booking.tenant, booking.serviceId, false);
  if (!loaded) return NOT_FOUND;
  const policyCheck = canReschedule(booking, loaded.ctx.policy, now, { actor });
  if (!policyCheck.ok) return { ok: false, code: policyCheck.reason };

  // เลื่อนนัดใช้ resource เดิม ตัวเลือกเดิม และจำนวนช่วงเดิม
  const snapshot = booking.options as unknown as Partial<OptionsSnapshot>;
  const ctx: ServiceContext = {
    ...loaded.ctx,
    ...(actor === "STAFF" ? { policy: staffSlotPolicy(loaded.ctx.policy) } : {}),
    resources: [{ id: booking.resourceId, sortOrder: 0 }],
  };
  const req: SlotRequest = {
    resourceId: booking.resourceId,
    options: snapshot.items ?? [],
    slots: snapshot.slots ?? 1,
    excludeBookingId: booking.id,
  };
  const newStartsAt = new Date(input.newStartsAt);
  const check = await checkSlot(deps.prisma, ctx, req, newStartsAt, now);
  if (check.kind === "unavailable") return { ok: false, code: "SLOT_UNAVAILABLE" };
  if (check.kind === "taken") return slotTaken(deps, ctx, req, newStartsAt);

  try {
    const updated = await runTx(deps.prisma, async (tx) => {
      await lockResource(tx, booking.resourceId);
      const row = await rescheduleRow(tx, {
        tenantId: booking.tenantId,
        bookingId: booking.id,
        expectedVersion: input.expectedVersion,
        startsAt: newStartsAt,
        endsAt: check.end,
        blockedUntil: new Date(check.end.getTime() + ctx.service.bufferAfterMin * MIN),
        now,
      });
      if (!row) return null;
      await recordEvent(tx, booking.id, {
        type: "RESCHEDULED",
        actor,
        at: now,
        meta: {
          fromStartsAt: booking.startsAt.toISOString(),
          toStartsAt: newStartsAt.toISOString(),
        },
      });
      await enqueueNotifications(tx, "RESCHEDULED", {
        ...row,
        contactEmail: booking.contactEmail,
        contactLineUserId: booking.contactLineUserId,
        now,
      });
      return row;
    });
    if (!updated) return versionConflict(deps, booking.id);
    return { ok: true, booking: updated };
  } catch (error) {
    if (isExclusionViolation(error)) return slotTaken(deps, ctx, req, newStartsAt);
    throw error;
  }
}

// ---------------------------------------------------------------------------
// transitionStatus / cancelBooking
// ---------------------------------------------------------------------------

async function applyTransition(
  deps: BookingDeps,
  booking: {
    id: string;
    tenantId: string;
    status: BookingStatus;
    startsAt: Date;
    version: number;
    contactEmail: string | null;
    contactLineUserId: string | null;
  },
  action: BookingAction,
  actor: Actor,
  meta?: Prisma.InputJsonValue,
): Promise<TransitionStatusResult> {
  const now = deps.clock.now();
  const next = transition(booking.status, action, { startsAt: booking.startsAt, now });
  if (!next.ok) return { ok: false, code: next.reason };

  const updated = await runTx(deps.prisma, async (tx) => {
    const row = await updateStatusRow(tx, {
      tenantId: booking.tenantId,
      bookingId: booking.id,
      expectedVersion: booking.version,
      to: next.to,
      now,
    });
    if (!row) return null;
    await recordEvent(tx, booking.id, {
      type: "STATUS_CHANGED",
      fromStatus: booking.status,
      toStatus: next.to,
      actor,
      at: now,
      ...(meta === undefined ? {} : { meta }),
    });
    await enqueueNotifications(tx, ACTION_EVENT[action], {
      ...row,
      contactEmail: booking.contactEmail,
      contactLineUserId: booking.contactLineUserId,
      now,
    });
    return row;
  });
  if (!updated) return versionConflict(deps, booking.id);
  return { ok: true, booking: updated };
}

/** พนักงานเปลี่ยนสถานะตามเครื่องสถานะ §6.3 (confirm / complete / no_show / cancel) */
export async function transitionStatus(
  deps: BookingDeps,
  ref: StaffBookingRef,
  rawInput: TransitionStatusInput,
): Promise<TransitionStatusResult> {
  const parsed = transitionStatusSchema.safeParse(rawInput);
  if (!parsed.success) return invalidInput(parsed.error);
  const input = parsed.data;

  const found = await findBooking(deps, ref);
  if (!found.ok) return NOT_FOUND;
  const { booking } = found;
  if (input.expectedVersion !== undefined && booking.version !== input.expectedVersion) {
    return versionConflict(deps, booking.id);
  }
  return applyTransition(deps, booking, input.action, "STAFF");
}

/** ยกเลิกนัด: ลูกค้าต้องผ่านกฎ cutoff ส่วนพนักงานข้าม cutoff ได้ (Spec §6.2) */
export async function cancelBooking(
  deps: BookingDeps,
  ref: BookingRef,
  rawInput: CancelBookingInput,
): Promise<CancelBookingResult> {
  const parsed = cancelBookingSchema.safeParse(rawInput);
  if (!parsed.success) return invalidInput(parsed.error);
  const input = parsed.data;

  const found = await findBooking(deps, ref);
  if (!found.ok) return found;
  const { booking, actor } = found;
  if (input.expectedVersion !== undefined && booking.version !== input.expectedVersion) {
    return versionConflict(deps, booking.id);
  }

  const policy = parseBookingPolicy(booking.tenant.bookingPolicy);
  const policyCheck = canCancel(booking, policy, deps.clock.now(), { actor });
  if (!policyCheck.ok) return { ok: false, code: policyCheck.reason };

  const result = await applyTransition(
    deps,
    booking,
    "cancel",
    actor,
    input.reason ? { reason: input.reason } : undefined,
  );
  // canCancel ผ่านแล้ว transition cancel จึงไม่มีทางได้ NOT_STARTED_YET
  if (!result.ok && result.code === "NOT_STARTED_YET")
    return { ok: false, code: "INVALID_TRANSITION" };
  return result;
}

// ---------------------------------------------------------------------------
// getBookingSummary: หน้าสรุปหลังจอง (อ่านอย่างเดียว) ด้วย manage token
// ---------------------------------------------------------------------------

export interface BookingSummary {
  tenantName: string;
  /** เบอร์โทรร้านสำหรับปุ่ม "โทรหาร้าน" (null = ร้านไม่ได้ตั้งเบอร์) */
  tenantPhone: string | null;
  /** คำเรียกผู้ให้บริการของร้าน เช่น สไตลิสต์ / คอร์ต / ช่างกรูม */
  resourceLabel: string;
  serviceName: string;
  resourceName: string;
  /** ชื่อผู้จองตามที่กรอก (ไม่ส่งเบอร์โทรหรืออีเมลกลับไปที่หน้า) */
  contactName: string;
  status: BookingStatus;
  startsAt: Date;
  endsAt: Date;
  durationMin: number;
  totalPriceSatang: number | null;
  slots: number;
  options: { label: string; kind: SlotOption["kind"] }[];
  optionLabels: string[];
  /** ใช้เป็น expectedVersion ตอนยกเลิก/เลื่อน */
  version: number;
  customerNote: string | null;
  lineLinked: boolean;
  rescheduleCount: number;
  canCancel: PolicyOutcome;
  canReschedule: PolicyOutcome;
}

/** ผลตรวจ policy พร้อมข้อความไทยอธิบายเหตุผลเมื่อทำไม่ได้ */
export type PolicyOutcome =
  | { ok: true }
  | { ok: false; reason: Exclude<PolicyResult, { ok: true }>["reason"]; message: string };

export type BookingSummaryResult =
  { ok: true; summary: BookingSummary } | { ok: false; code: "NOT_FOUND" | "TOKEN_EXPIRED" };

export async function getBookingSummary(
  deps: BookingDeps,
  input: { tenantSlug: string; token: string },
): Promise<BookingSummaryResult> {
  const found = await findBooking(deps, { by: "token", ...input });
  if (!found.ok) return { ok: false, code: found.code };
  const { booking } = found;
  // กรองด้วย tenantId ของนัดทุกครั้ง (CLAUDE.md กฎข้อ 3)
  const [service, resource] = await Promise.all([
    deps.prisma.service.findFirst({
      where: { id: booking.serviceId, tenantId: booking.tenantId },
      select: { name: true },
    }),
    deps.prisma.resource.findFirst({
      where: { id: booking.resourceId, tenantId: booking.tenantId },
      select: { name: true },
    }),
  ]);
  if (!service || !resource) return { ok: false, code: "NOT_FOUND" };
  const snapshot = booking.options as unknown as Partial<OptionsSnapshot>;
  const items = snapshot.items ?? [];
  return {
    ok: true,
    summary: {
      tenantName: booking.tenant.name,
      tenantPhone: booking.tenant.phone,
      resourceLabel: booking.tenant.resourceLabel,
      serviceName: service.name,
      resourceName: resource.name,
      contactName: booking.contactName,
      status: booking.status,
      startsAt: booking.startsAt,
      endsAt: booking.endsAt,
      durationMin:
        snapshot.durationMin ??
        Math.round((booking.endsAt.getTime() - booking.startsAt.getTime()) / MIN),
      totalPriceSatang: snapshot.totalPriceSatang ?? null,
      slots: snapshot.slots ?? 1,
      options: items.map((o) => ({ label: o.label, kind: o.kind })),
      optionLabels: items.map((o) => o.label),
      version: booking.version,
      customerNote: booking.customerNote,
      lineLinked: booking.contactLineUserId !== null,
      rescheduleCount: booking.rescheduleCount,
      canCancel: outcome("cancel", booking, deps.clock.now()),
      canReschedule: outcome("reschedule", booking, deps.clock.now()),
    },
  };
}

function outcome(
  action: "cancel" | "reschedule",
  booking: Parameters<typeof canCancel>[0] & {
    status: BookingStatus;
    tenant: { bookingPolicy: unknown };
  },
  now: Date,
): PolicyOutcome {
  const policy = parseBookingPolicy(booking.tenant.bookingPolicy);
  const r =
    action === "cancel" ? canCancel(booking, policy, now) : canReschedule(booking, policy, now);
  if (r.ok) return { ok: true };
  return {
    ok: false,
    reason: r.reason,
    message: policyReasonMessage(action, r.reason, { policy, status: booking.status }),
  };
}

// ---------------------------------------------------------------------------
// เวลาว่างสำหรับเลื่อนนัด / ผูก LINE จำลอง / ไฟล์ปฏิทิน (ทั้งหมดอ้างนัดด้วย manage token)
// ---------------------------------------------------------------------------

export type RescheduleAvailabilityResult =
  | { ok: true; timezone: string; today: string; days: DayAvailability[] }
  | Extract<Failure, { code: "NOT_FOUND" | "TOKEN_EXPIRED" | PolicyReason }>;

/** เวลาว่าง 14 วันของ resource เดิม ตัวเลือกเดิม จำนวนช่วงเดิม (ไม่นับนัดตัวเองเป็นนัดที่ชน) */
export async function getRescheduleAvailability(
  deps: BookingDeps,
  input: { tenantSlug: string; token: string },
): Promise<RescheduleAvailabilityResult> {
  const found = await findBooking(deps, { by: "token", ...input });
  if (!found.ok) return found;
  return rescheduleAvailabilityOf(deps, found.booking, found.actor);
}

/** ตัวเลือกเวลาเลื่อนนัดของ staff: engine เดียวกับลูกค้า แต่ข้าม cutoff และ lead time (ไม่ข้ามเครื่องสถานะ) */
export async function getStaffRescheduleAvailability(
  deps: BookingDeps,
  ref: StaffBookingRef,
): Promise<RescheduleAvailabilityResult> {
  const found = await findBooking(deps, ref);
  if (!found.ok) return { ok: false, code: "NOT_FOUND" };
  return rescheduleAvailabilityOf(deps, found.booking, found.actor);
}

async function rescheduleAvailabilityOf(
  deps: BookingDeps,
  booking: Prisma.BookingGetPayload<{ include: { tenant: true } }>,
  actor: Actor,
): Promise<RescheduleAvailabilityResult> {
  const now = deps.clock.now();
  const loaded = await loadServiceContext(deps.prisma, booking.tenant, booking.serviceId, false);
  if (!loaded) return NOT_FOUND;
  const check = canReschedule(booking, loaded.ctx.policy, now, { actor });
  if (!check.ok) return { ok: false, code: check.reason };
  const snapshot = booking.options as unknown as Partial<OptionsSnapshot>;
  const ctx: ServiceContext = {
    ...loaded.ctx,
    ...(actor === "STAFF" ? { policy: staffSlotPolicy(loaded.ctx.policy) } : {}),
    resources: [{ id: booking.resourceId, sortOrder: 0 }],
  };
  const today = bangkokDateKey(now, ctx.timezone);
  const days = await listDays(
    deps.prisma,
    ctx,
    {
      resourceId: booking.resourceId,
      options: snapshot.items ?? [],
      slots: snapshot.slots ?? 1,
      excludeBookingId: booking.id,
    },
    today,
    14,
    now,
  );
  return { ok: true, timezone: ctx.timezone, today, days };
}

export type LinkLineResult =
  | { ok: true; linked: true }
  | Extract<Failure, { code: "NOT_FOUND" | "TOKEN_EXPIRED" | "INVALID_TRANSITION" }>;

/**
 * ผูก LINE แบบจำลอง (M5b): ตั้ง contactLineUserId ปลอมรูปแบบ Umock… ไม่เปลี่ยน version ของนัด
 * LIFF จริงอยู่ใน M7b ผู้เรียกต้องตรวจว่า LINE_MODE=mock ก่อน
 */
export async function linkLineMock(
  deps: BookingDeps,
  input: { tenantSlug: string; token: string },
): Promise<LinkLineResult> {
  const found = await findBooking(deps, { by: "token", ...input });
  if (!found.ok) return found;
  const { booking } = found;
  if (booking.status !== "PENDING" && booking.status !== "CONFIRMED") {
    return { ok: false, code: "INVALID_TRANSITION" };
  }
  if (booking.contactLineUserId === null) {
    const fake = `Umock${createHash("sha256").update(booking.id).digest("hex").slice(0, 27)}`;
    await deps.prisma.booking.updateMany({
      where: { id: booking.id, tenantId: booking.tenantId, contactLineUserId: null },
      data: { contactLineUserId: fake },
    });
  }
  return { ok: true, linked: true };
}

export type CalendarResult =
  | { ok: true; ics: string; filename: string }
  | Extract<Failure, { code: "NOT_FOUND" | "TOKEN_EXPIRED" | "INVALID_TRANSITION" }>;

/** ไฟล์ .ics ของนัด (ไม่มีเบอร์โทร อีเมล หรือ token) */
export async function getBookingCalendar(
  deps: BookingDeps,
  input: { tenantSlug: string; token: string },
): Promise<CalendarResult> {
  const result = await getBookingSummary(deps, input);
  if (!result.ok) return result;
  const s = result.summary;
  if (s.status !== "PENDING" && s.status !== "CONFIRMED") {
    return { ok: false, code: "INVALID_TRANSITION" };
  }
  const found = await findBooking(deps, { by: "token", ...input });
  if (!found.ok) return found;
  const ics = buildBookingIcs({
    uid: `${found.booking.id}@thai-booking`,
    summary: `${s.serviceName} · ${s.tenantName}`,
    description: `${s.resourceLabel}: ${s.resourceName} (นัดสาธิต ข้อมูลทั้งหมดเป็นข้อมูลสมมติ)`,
    location: s.tenantName,
    startsAt: s.startsAt,
    endsAt: s.endsAt,
    now: deps.clock.now(),
    sequence: found.booking.version - 1,
  });
  return { ok: true, ics, filename: "thai-booking-appointment.ics" };
}
