import type { BookingPolicy } from "@/domain/booking";
import {
  addDays,
  bangkokDateKey,
  dateRange,
  getAvailableSlots,
  nearestStarts,
  startOfDay,
  type AvailableSlot,
  type DateKey,
  type ExistingBooking,
  type SlotInput,
  type SlotOption,
  type SlotService,
  type SlotTimeOff,
  type SlotWorkingHours,
} from "@/domain/time";
import type { PrismaClient } from "@/generated/prisma/client";

import type { Alternative } from "./types";

/** ข้อมูลที่ต้องใช้คำนวณช่วงว่างของบริการหนึ่งในร้านหนึ่ง (โหลดโดยกรอง tenantId แล้ว) */
export interface ServiceContext {
  tenantId: string;
  timezone: string;
  policy: BookingPolicy;
  service: SlotService & { id: string };
  /** resource ที่ลองได้ เรียงตาม sortOrder */
  resources: { id: string; sortOrder: number }[];
}

export interface SlotRequest {
  resourceId: string | "ANY";
  options: readonly SlotOption[];
  slots: number;
  /** ไม่นับนัดนี้เป็นนัดที่ชน (ใช้ตอนเลื่อนนัด) */
  excludeBookingId?: string;
}

interface Schedule {
  workingHours: SlotWorkingHours[];
  timeOff: SlotTimeOff[];
  bookings: (ExistingBooking & { id: string })[];
}

/** โหลดเวลาทำการ วันหยุด และนัดที่ยังมีผลในช่วง "วันที่เปิด" first..last (เผื่อช่วงข้ามเที่ยงคืน) */
async function loadSchedule(
  prisma: PrismaClient,
  ctx: ServiceContext,
  first: DateKey,
  last: DateKey,
  excludeBookingId: string | undefined,
): Promise<Schedule> {
  const from = startOfDay(first, ctx.timezone);
  const to = startOfDay(addDays(last, 2), ctx.timezone);
  const resourceIds = ctx.resources.map((r) => r.id);

  const [workingHours, timeOff, bookings] = await Promise.all([
    prisma.workingHours.findMany({ where: { tenantId: ctx.tenantId } }),
    prisma.timeOff.findMany({
      where: { tenantId: ctx.tenantId, startsAt: { lt: to }, endsAt: { gt: from } },
    }),
    prisma.$queryRaw<{ id: string; resourceId: string; start: Date; end: Date }[]>`
      SELECT id, "resourceId", lower("blockedRange") AS start, upper("blockedRange") AS end
      FROM "Booking"
      WHERE "tenantId" = ${ctx.tenantId}::uuid
        AND "resourceId" = ANY(${resourceIds}::uuid[])
        AND status IN ('PENDING', 'CONFIRMED')
        AND "blockedRange" && tstzrange(${from}::timestamptz, ${to}::timestamptz, '[)')`,
  ]);

  return {
    workingHours,
    timeOff,
    bookings: bookings
      .filter((b) => b.id !== excludeBookingId)
      .map((b) => ({
        id: b.id,
        resourceId: b.resourceId,
        status: "CONFIRMED",
        blockedRange: { start: b.start, end: b.end },
      })),
  };
}

function slotsOf(
  ctx: ServiceContext,
  req: SlotRequest,
  schedule: Schedule,
  date: DateKey,
  now: Date,
  ignoreBookings = false,
): AvailableSlot[] {
  const input: SlotInput = {
    tenant: { timezone: ctx.timezone, bookingPolicy: ctx.policy },
    service: ctx.service,
    options: req.options,
    resourceId: req.resourceId,
    resources: ctx.resources,
    date,
    now,
    workingHours: schedule.workingHours,
    timeOff: schedule.timeOff,
    existingBookings: ignoreBookings ? [] : schedule.bookings,
  };
  return getAvailableSlots(input);
}

export type SlotCheck =
  | {
      kind: "available";
      date: DateKey;
      end: Date;
      resourceIds: string[];
      bookingsThatDay: Map<string, number>;
    }
  | { kind: "taken" }
  | { kind: "unavailable" };

/**
 * ตรวจว่าจุดเริ่ม `start` จองได้หรือไม่ตาม Time Engine (คำนวณซ้ำฝั่งเซิร์ฟเวอร์)
 * - unavailable: ไม่ใช่ช่วงที่ร้านเปิดให้จองเลย (นอกเวลา ไม่อยู่บนตาราง เลย lead/advance)
 * - taken: เป็นช่วงที่เปิดให้จอง แต่ทุก resource ที่ขอไม่ว่าง
 */
export async function checkSlot(
  prisma: PrismaClient,
  ctx: ServiceContext,
  req: SlotRequest,
  start: Date,
  now: Date,
): Promise<SlotCheck> {
  // ช่วงหลังเที่ยงคืนเป็นของ "วันที่เปิด" (วันก่อนหน้า) จึงต้องดูทั้งสองวัน
  const day = bangkokDateKey(start, ctx.timezone);
  const dates = [addDays(day, -1), day];
  const schedule = await loadSchedule(prisma, ctx, dates[0], day, req.excludeBookingId);

  let offered = false;
  for (const date of dates) {
    const match = (slots: AvailableSlot[]) =>
      slots
        .find((s) => s.start.getTime() === start.getTime())
        ?.choices.find((c) => c.slots === req.slots);

    const free = match(slotsOf(ctx, req, schedule, date, now));
    if (free) {
      return {
        kind: "available",
        date,
        end: free.end,
        resourceIds: free.resourceIds,
        bookingsThatDay: countBookingsThatDay(schedule, ctx, date),
      };
    }
    offered ||= match(slotsOf(ctx, req, schedule, date, now, true)) !== undefined;
  }
  return offered ? { kind: "taken" } : { kind: "unavailable" };
}

function countBookingsThatDay(schedule: Schedule, ctx: ServiceContext, date: DateKey) {
  const from = startOfDay(date, ctx.timezone).getTime();
  const to = startOfDay(addDays(date, 1), ctx.timezone).getTime();
  const counts = new Map<string, number>();
  for (const b of schedule.bookings) {
    const t = b.blockedRange.start.getTime();
    if (t >= from && t < to) counts.set(b.resourceId, (counts.get(b.resourceId) ?? 0) + 1);
  }
  return counts;
}

/** จำนวนวันที่ค้นหาเวลาว่างใกล้เคียง: วันก่อนหน้า 1 วัน ถึงหลังวันที่ขอ 7 วัน */
const ALTERNATIVE_DAYS_BEFORE = 1;
const ALTERNATIVE_DAYS_AFTER = 7;

/** เวลาว่างใกล้เคียง `target` ที่สุด `count` ช่วง (Spec §7 ด่านที่ 2 ข้อ 3) */
export async function findAlternatives(
  prisma: PrismaClient,
  ctx: ServiceContext,
  req: SlotRequest,
  target: Date,
  now: Date,
  count = 3,
): Promise<Alternative[]> {
  const day = bangkokDateKey(target, ctx.timezone);
  const first = addDays(day, -ALTERNATIVE_DAYS_BEFORE);
  const last = addDays(day, ALTERNATIVE_DAYS_AFTER);
  const schedule = await loadSchedule(prisma, ctx, first, last, req.excludeBookingId);

  const candidates: { start: Date; end: Date }[] = [];
  for (let date = first; date <= last; date = addDays(date, 1)) {
    for (const slot of slotsOf(ctx, req, schedule, date, now)) {
      const choice = slot.choices.find((c) => c.slots === req.slots);
      if (choice) candidates.push({ start: slot.start, end: choice.end });
    }
  }
  return nearestStarts(candidates, target, count).map((c) => ({
    startsAt: c.start,
    endsAt: c.end,
  }));
}

// ---------------------------------------------------------------------------
// เวลาว่างหลายวันในคำขอเดียว (หน้าจอง/หน้าร้าน)
// ---------------------------------------------------------------------------

export interface AvailabilityChoice {
  slots: number;
  end: Date;
  resourceIds: string[];
}

export interface AvailabilitySlot {
  start: Date;
  choices: AvailabilityChoice[];
}

export interface DayAvailability {
  /** "วันที่เปิด" ในเขตเวลาร้าน (ช่วงหลังเที่ยงคืนนับเป็นของวันนี้) */
  date: DateKey;
  /** จุดเริ่มที่ว่างจริง (หักนัดที่มีผลแล้ว) */
  slots: AvailabilitySlot[];
  /** จุดเริ่มที่ร้านเปิดให้จองโดยไม่นับนัดเดิม ใช้แสดงช่อง "เต็ม" ในตารางคอร์ต */
  open: { start: Date; resourceIds: string[] }[];
}

/** เวลาว่าง `count` วันตั้งแต่ `from` โหลดตารางครั้งเดียวแล้วคำนวณทีละวันด้วย Time Engine */
export async function listDays(
  prisma: PrismaClient,
  ctx: ServiceContext,
  req: SlotRequest,
  from: DateKey,
  count: number,
  now: Date,
  withOpen = true,
): Promise<DayAvailability[]> {
  const schedule = await loadSchedule(
    prisma,
    ctx,
    from,
    addDays(from, count - 1),
    req.excludeBookingId,
  );
  return dateRange(from, count).map((date) => ({
    date,
    slots: slotsOf(ctx, req, schedule, date, now).map((slot) => ({
      start: slot.start,
      choices: slot.choices.map((c) => ({
        slots: c.slots,
        end: c.end,
        resourceIds: c.resourceIds,
      })),
    })),
    open: withOpen
      ? slotsOf(ctx, req, schedule, date, now, true).map((slot) => ({
          start: slot.start,
          resourceIds: slot.choices[0]?.resourceIds ?? [],
        }))
      : [],
  }));
}
