/**
 * ข้อมูลสำหรับหน้าหลังบ้าน (อ่านอย่างเดียว) ทุก query กรองด้วย tenantId จาก StaffContext (Membership)
 */
import {
  businessDate,
  parseCalendarDate,
  parseCalendarView,
  weekOf,
  type CalendarView,
} from "@/domain/admin";
import type { BookingStatus } from "@/domain/booking";
import { maskEmail, maskLineUserId, type NotificationChannel } from "@/domain/notification";
import { addDays, bangkokDateKey, startOfDay, type DateKey, type HourMinute } from "@/domain/time";
import {
  listDays,
  loadServiceContext,
  pickOptions,
  type AvailabilityResult,
  type BookingDeps,
} from "@/server/booking";
import { AVAILABILITY_DAYS } from "@/server/booking";
import { staffSlotPolicy } from "@/domain/booking";
import { listMockMessages } from "@/server/notification";
import { z } from "zod";

import { authorize, type Forbidden, type StaffContext } from "./access";

const NOT_FOUND = { ok: false, code: "NOT_FOUND" } as const;

// ---------------------------------------------------------------------------
// ปฏิทิน
// ---------------------------------------------------------------------------

export interface CalendarEntry {
  id: string;
  resourceId: string;
  resourceName: string;
  serviceName: string;
  contactName: string;
  status: BookingStatus;
  startsAt: Date;
  endsAt: Date;
  /** "วันที่เปิด" ของนัด (นัดหลังเที่ยงคืนของร้านที่ปิดดึกนับเป็นวันก่อนหน้า) */
  date: DateKey;
  version: number;
}

export interface CalendarData {
  ok: true;
  view: CalendarView;
  date: DateKey;
  today: DateKey;
  /** day = [date], week = จันทร์–อาทิตย์ */
  days: DateKey[];
  tenant: { name: string; resourceLabel: string; timezone: string };
  resources: { id: string; name: string; kind: string }[];
  /** มุมมองสัปดาห์แยกตาม resource ทีละคน (day = null) */
  selectedResourceId: string | null;
  /** เวลาเปิด–ปิดของวันที่เลือก (มุมมองรายวัน) null = ร้านปิด */
  hours: { opensAt: HourMinute; closesAt: HourMinute } | null;
  bookings: CalendarEntry[];
}

export async function getCalendar(
  deps: BookingDeps,
  ctx: StaffContext,
  input: { date?: string; view?: string; resourceId?: string },
): Promise<CalendarData | Forbidden | typeof NOT_FOUND> {
  const denied = authorize(ctx, "booking.view");
  if (denied) return denied;
  const { prisma, clock } = deps;

  const tenant = await prisma.tenant.findUnique({
    where: { id: ctx.tenantId },
    select: { name: true, resourceLabel: true, timezone: true },
  });
  if (!tenant) return NOT_FOUND;

  const [allResources, hourRows] = await Promise.all([
    prisma.resource.findMany({
      where: { tenantId: ctx.tenantId },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    }),
    prisma.workingHours.findMany({
      where: { tenantId: ctx.tenantId, resourceId: null },
      orderBy: [{ opensAt: "asc" }],
    }),
  ]);
  const resources = allResources.filter((r) => r.isActive);
  const hoursOf = (weekday: number) => {
    const h = hourRows.find((x) => x.weekday === weekday);
    return h ? { opensAt: h.opensAt, closesAt: h.closesAt } : null;
  };

  const view = parseCalendarView(input.view);
  const today = bangkokDateKey(clock.now(), tenant.timezone);
  const date = parseCalendarDate(input.date, today);
  const days = view === "week" ? weekOf(date).days : [date];
  const selectedResourceId =
    view === "week"
      ? (resources.find((r) => r.id === input.resourceId)?.id ?? resources[0]?.id ?? null)
      : null;

  const from = startOfDay(days[0]!, tenant.timezone);
  const to = startOfDay(addDays(days[days.length - 1]!, 2), tenant.timezone);
  const rows = await prisma.booking.findMany({
    where: {
      tenantId: ctx.tenantId,
      startsAt: { gte: from, lt: to },
      ...(selectedResourceId ? { resourceId: selectedResourceId } : {}),
    },
    include: { service: { select: { name: true } } },
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
  });

  const names = new Map(allResources.map((r) => [r.id, r.name]));
  const bookings: CalendarEntry[] = rows
    .map((b) => ({
      id: b.id,
      resourceId: b.resourceId,
      resourceName: names.get(b.resourceId) ?? "",
      serviceName: b.service.name,
      contactName: b.contactName,
      status: b.status,
      startsAt: b.startsAt,
      endsAt: b.endsAt,
      date: businessDate(b.startsAt, (weekday) => hoursOf(weekday)),
      version: b.version,
    }))
    .filter((b) => days.includes(b.date));

  return {
    ok: true,
    view,
    date,
    today,
    days,
    tenant,
    resources: resources.map((r) => ({ id: r.id, name: r.name, kind: r.kind })),
    selectedResourceId,
    hours: view === "day" ? hoursOf(new Date(`${date}T12:00:00Z`).getUTCDay()) : null,
    bookings,
  };
}

// ---------------------------------------------------------------------------
// ฟอร์มสร้างนัดแทนลูกค้า
// ---------------------------------------------------------------------------

export interface WalkInFormData {
  ok: true;
  resourceLabel: string;
  resources: { id: string; name: string }[];
  services: {
    id: string;
    name: string;
    durationMin: number;
    priceSatang: number | null;
    mode: "FIXED" | "MULTI_SLOT";
    slotStepMin: number | null;
    maxSlots: number | null;
    resourceIds: string[];
    options: {
      id: string;
      label: string;
      kind: "VARIANT" | "ADDON";
      extraDurationMin: number;
      priceDeltaSatang: number;
    }[];
  }[];
}

export async function getWalkInFormData(
  deps: BookingDeps,
  ctx: StaffContext,
): Promise<WalkInFormData | Forbidden | typeof NOT_FOUND> {
  const denied = authorize(ctx, "booking.create");
  if (denied) return denied;
  const tenant = await deps.prisma.tenant.findUnique({
    where: { id: ctx.tenantId },
    select: { resourceLabel: true },
  });
  if (!tenant) return NOT_FOUND;
  const [resources, services] = await Promise.all([
    deps.prisma.resource.findMany({
      where: { tenantId: ctx.tenantId, isActive: true },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    }),
    deps.prisma.service.findMany({
      where: { tenantId: ctx.tenantId, isActive: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      include: { options: { orderBy: [{ kind: "asc" }, { label: "asc" }] }, resources: true },
    }),
  ]);
  const activeIds = new Set(resources.map((r) => r.id));
  return {
    ok: true,
    resourceLabel: tenant.resourceLabel,
    resources: resources.map((r) => ({ id: r.id, name: r.name })),
    services: services.map((s) => ({
      id: s.id,
      name: s.name,
      durationMin: s.durationMin,
      priceSatang: s.priceSatang,
      mode: s.mode,
      slotStepMin: s.slotStepMin,
      maxSlots: s.maxSlots,
      resourceIds: s.resources.map((r) => r.resourceId).filter((id) => activeIds.has(id)),
      options: s.options.map((o) => ({
        id: o.id,
        label: o.label,
        kind: o.kind,
        extraDurationMin: o.extraDurationMin,
        priceDeltaSatang: o.priceDeltaSatang,
      })),
    })),
  };
}

const walkInSchema = z.object({
  serviceId: z.uuid(),
  optionIds: z.array(z.uuid()).max(20).default([]),
});

/** เวลาว่าง 14 วันสำหรับ walk-in: engine เดียวกับลูกค้า แต่ไม่ติด lead time ของลูกค้า */
export async function getWalkInAvailability(
  deps: BookingDeps,
  ctx: StaffContext,
  rawInput: { serviceId: string; optionIds?: string[] },
): Promise<AvailabilityResult | Forbidden> {
  const denied = authorize(ctx, "booking.create");
  if (denied) return denied;
  const parsed = walkInSchema.safeParse(rawInput);
  if (!parsed.success) return NOT_FOUND;
  const { prisma, clock } = deps;
  const tenant = await prisma.tenant.findUnique({ where: { id: ctx.tenantId } });
  if (!tenant) return NOT_FOUND;
  const loaded = await loadServiceContext(prisma, tenant, parsed.data.serviceId, true);
  if (!loaded) return NOT_FOUND;
  const picked = pickOptions(loaded.options, parsed.data.optionIds);
  if (!picked.ok) return picked;

  const now = clock.now();
  const today = bangkokDateKey(now, tenant.timezone);
  const days = await listDays(
    prisma,
    { ...loaded.ctx, policy: staffSlotPolicy(loaded.ctx.policy) },
    { resourceId: "ANY", options: picked.items, slots: 1 },
    today,
    AVAILABILITY_DAYS,
    now,
  );
  return { ok: true, timezone: tenant.timezone, today, days };
}

// ---------------------------------------------------------------------------
// กล่องข้อความจำลอง และงานแจ้งเตือนที่ FAILED
// ---------------------------------------------------------------------------

export interface InboxMessage {
  id: string;
  bookingId: string;
  channel: NotificationChannel;
  template: string;
  /** ผู้รับแบบซ่อนบางส่วน */
  to: string;
  subject: string | null;
  text: string;
  createdAt: Date;
  contactName: string;
  serviceName: string;
}

export async function getInbox(
  deps: BookingDeps,
  ctx: StaffContext,
  input: { channel?: NotificationChannel },
): Promise<{ ok: true; messages: InboxMessage[] } | Forbidden> {
  const denied = authorize(ctx, "inbox.view");
  if (denied) return denied;
  const messages = await listMockMessages(deps.prisma, ctx.tenantId, {
    ...(input.channel ? { channel: input.channel } : {}),
    limit: 100,
  });
  const bookings = await deps.prisma.booking.findMany({
    where: { tenantId: ctx.tenantId, id: { in: [...new Set(messages.map((m) => m.bookingId))] } },
    select: { id: true, contactName: true, service: { select: { name: true } } },
  });
  const byId = new Map(bookings.map((b) => [b.id, b]));
  return {
    ok: true,
    messages: messages.map((m) => ({
      id: m.id,
      bookingId: m.bookingId,
      channel: m.channel,
      template: m.template,
      to: m.to,
      subject: m.subject,
      text: m.text,
      createdAt: m.createdAt,
      contactName: byId.get(m.bookingId)?.contactName ?? "",
      serviceName: byId.get(m.bookingId)?.service.name ?? "",
    })),
  };
}

export interface FailedJob {
  id: string;
  bookingId: string;
  channel: NotificationChannel;
  template: string;
  attempts: number;
  lastError: string | null;
  sendAt: Date;
  contactName: string;
  serviceName: string;
  /** ผู้รับแบบซ่อนบางส่วน */
  recipient: string;
}

const FAILED_LIST_LIMIT = 100;

export async function countFailedJobs(
  deps: BookingDeps,
  ctx: StaffContext,
): Promise<number | Forbidden> {
  const denied = authorize(ctx, "jobs.view");
  if (denied) return denied;
  return deps.prisma.notificationJob.count({
    where: { tenantId: ctx.tenantId, status: "FAILED" },
  });
}

export async function getFailedJobs(
  deps: BookingDeps,
  ctx: StaffContext,
): Promise<{ ok: true; count: number; jobs: FailedJob[] } | Forbidden> {
  const denied = authorize(ctx, "jobs.view");
  if (denied) return denied;
  const where = { tenantId: ctx.tenantId, status: "FAILED" as const };
  const [count, rows] = await Promise.all([
    deps.prisma.notificationJob.count({ where }),
    deps.prisma.notificationJob.findMany({
      where,
      orderBy: [{ sendAt: "desc" }, { id: "asc" }],
      take: FAILED_LIST_LIMIT,
      include: {
        booking: {
          select: {
            contactName: true,
            contactEmail: true,
            contactLineUserId: true,
            service: { select: { name: true } },
          },
        },
      },
    }),
  ]);
  return {
    ok: true,
    count,
    jobs: rows.map((j) => ({
      id: j.id,
      bookingId: j.bookingId,
      channel: j.channel,
      template: j.template,
      attempts: j.attempts,
      lastError: j.lastError,
      sendAt: j.sendAt,
      contactName: j.booking.contactName,
      serviceName: j.booking.service.name,
      recipient:
        j.channel === "EMAIL"
          ? j.booking.contactEmail
            ? maskEmail(j.booking.contactEmail)
            : "ไม่มีอีเมล"
          : j.booking.contactLineUserId
            ? maskLineUserId(j.booking.contactLineUserId)
            : "ยังไม่ผูก LINE",
    })),
  };
}

// ---------------------------------------------------------------------------
// ภาพรวม
// ---------------------------------------------------------------------------

export interface DashboardData {
  ok: true;
  today: DateKey;
  tenant: { name: string; resourceLabel: string };
  todayBookings: CalendarEntry[];
  /** นัดรอยืนยันที่ยังไม่ถึงเวลานัด */
  pendingCount: number;
  failedJobs: number;
}

export async function getDashboard(
  deps: BookingDeps,
  ctx: StaffContext,
): Promise<DashboardData | Forbidden | typeof NOT_FOUND> {
  const denied = authorize(ctx, "booking.view");
  if (denied) return denied;
  const day = await getCalendar(deps, ctx, { view: "day" });
  if (!day.ok) return day;
  const [pendingCount, failedJobs] = await Promise.all([
    deps.prisma.booking.count({
      where: { tenantId: ctx.tenantId, status: "PENDING", startsAt: { gt: deps.clock.now() } },
    }),
    deps.prisma.notificationJob.count({ where: { tenantId: ctx.tenantId, status: "FAILED" } }),
  ]);
  return {
    ok: true,
    today: day.today,
    tenant: { name: day.tenant.name, resourceLabel: day.tenant.resourceLabel },
    todayBookings: day.bookings,
    pendingCount,
    failedJobs,
  };
}
