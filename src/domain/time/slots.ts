import type { BookingPolicy } from "../booking/policy";
import { isActive, type BookingStatus } from "../booking/status";
import { overlaps, type Interval } from "./intervals";
import { BANGKOK_TZ, startOfDay, type DateKey } from "./tz";
import { getOpenWindows, type TimeOffRange, type WorkingHoursRule } from "./working-windows";

export type ServiceMode = "FIXED" | "MULTI_SLOT";

export interface SlotService {
  durationMin: number;
  bufferAfterMin: number;
  mode: ServiceMode;
  /** MULTI_SLOT: ความยาวของแต่ละช่วงที่ต่อเพิ่ม (ไม่ตั้ง = durationMin) */
  slotStepMin?: number | null;
  /** MULTI_SLOT: จำนวนช่วงต่อเนื่องสูงสุด (ไม่ตั้ง = 1) */
  maxSlots?: number | null;
}

export interface SlotOption {
  kind: "VARIANT" | "ADDON";
  extraDurationMin: number;
}

export type SlotPolicy = Pick<
  BookingPolicy,
  "slotIntervalMin" | "minLeadMin" | "maxAdvanceDays" | "bufferMayExceedClose"
>;

/** resourceId = null/undefined คือกฎของร้าน */
export interface SlotWorkingHours extends WorkingHoursRule {
  resourceId?: string | null;
}

/** resourceId = null/undefined คือวันหยุดของทั้งร้าน */
export interface SlotTimeOff extends TimeOffRange {
  resourceId?: string | null;
}

export interface ExistingBooking {
  resourceId: string;
  status: BookingStatus;
  /** [startsAt, endsAt + buffer) ตาม blockedRange ในฐานข้อมูล */
  blockedRange: Interval;
}

export interface SlotInput {
  tenant: { timezone?: string; bookingPolicy: SlotPolicy };
  service: SlotService;
  options: readonly SlotOption[];
  resourceId: string | "ANY";
  /** resource ที่ทำบริการนี้ได้ (ผู้เรียกกรองตาม ResourceService และ isActive แล้ว) เรียงตาม sortOrder */
  resources: readonly { id: string }[];
  /** "วันที่เปิด" ในเขตเวลาร้าน: ช่วงที่ข้ามเที่ยงคืนนับเป็นของวันนี้ */
  date: DateKey;
  now: Date;
  workingHours: readonly SlotWorkingHours[];
  timeOff: readonly SlotTimeOff[];
  existingBookings: readonly ExistingBooking[];
}

export interface SlotChoice {
  /** จำนวนช่วงต่อเนื่อง (FIXED = 1 เสมอ) */
  slots: number;
  /** ระยะเวลาตัวบริการ ไม่รวม buffer */
  durationMin: number;
  end: Date;
  /** resource ที่ว่างสำหรับตัวเลือกนี้ เรียงตามลำดับใน input.resources */
  resourceIds: string[];
}

export interface AvailableSlot {
  start: Date;
  choices: SlotChoice[];
}

const MIN = 60_000;

function assertPositiveInt(value: number, name: string): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw new RangeError(`${name} ต้องเป็นจำนวนเต็มที่มากกว่า 0 (ได้ ${value})`);
  }
}

/** ระยะเวลารวม = durationMin + Σ extraDurationMin ของทุกตัวเลือก (Spec §6.1 ข้อ 1) */
export function totalDurationMin(service: SlotService, options: readonly SlotOption[]): number {
  return options.reduce((sum, o) => sum + o.extraDurationMin, service.durationMin);
}

/** ระยะเวลาของแต่ละตัวเลือกจำนวนช่วง: n ช่วง = ระยะเวลารวม + (n − 1) × slotStepMin */
function lengthsOf(service: SlotService, options: readonly SlotOption[]): number[] {
  const base = totalDurationMin(service, options);
  assertPositiveInt(base, "ระยะเวลารวมของบริการ");
  if (service.mode === "FIXED") return [base];
  const step = service.slotStepMin ?? service.durationMin;
  const max = service.maxSlots ?? 1;
  assertPositiveInt(step, "slotStepMin");
  assertPositiveInt(max, "maxSlots");
  return Array.from({ length: max }, (_, i) => base + i * step);
}

/**
 * ช่วงเวลาว่างของวัน `date` (Spec §6.1)
 * - ตัวบริการต้องอยู่ในช่วงเปิด ส่วน buffer เลยเวลาปิดได้ถ้า bufferMayExceedClose ไม่ใช่ false
 * - [start, end + buffer) ต้องไม่ชนกับ blockedRange ของนัด PENDING/CONFIRMED ของ resource เดียวกัน
 * - start อยู่ใน [now + minLeadMin, now + maxAdvanceDays] (รวมขอบทั้งสองข้าง)
 * - จุดเริ่มอยู่บนตารางทุก slotIntervalMin นับจากเที่ยงคืนของ `date`
 */
export function getAvailableSlots(input: SlotInput): AvailableSlot[] {
  const tz = input.tenant.timezone ?? BANGKOK_TZ;
  const policy = input.tenant.bookingPolicy;
  assertPositiveInt(policy.slotIntervalMin, "slotIntervalMin");
  const lengths = lengthsOf(input.service, input.options);
  const bufferMs = input.service.bufferAfterMin * MIN;
  const fitTailMs = policy.bufferMayExceedClose === false ? bufferMs : 0;

  const stepMs = policy.slotIntervalMin * MIN;
  const anchor = startOfDay(input.date, tz).getTime();
  const earliest = input.now.getTime() + policy.minLeadMin * MIN;
  const latest = input.now.getTime() + policy.maxAdvanceDays * 1440 * MIN;

  const candidates =
    input.resourceId === "ANY"
      ? input.resources
      : input.resources.filter((r) => r.id === input.resourceId);

  const shopHours = input.workingHours.filter((w) => w.resourceId == null);
  // start(ms) → index ของ lengths → resourceIds
  const found = new Map<number, string[][]>();

  for (const resource of candidates) {
    const windows = getOpenWindows({
      date: input.date,
      shopHours,
      resourceHours: input.workingHours.filter((w) => w.resourceId === resource.id),
      timeOff: input.timeOff.filter((t) => t.resourceId == null || t.resourceId === resource.id),
      tz,
    });
    const busy = input.existingBookings
      .filter((b) => b.resourceId === resource.id && isActive(b.status))
      .map((b) => b.blockedRange);

    for (const w of windows) {
      const lower = Math.max(w.start.getTime(), earliest);
      const first = anchor + Math.ceil((lower - anchor) / stepMs) * stepMs;
      for (let t = first; t <= latest; t += stepMs) {
        // ความยาวเรียงจากสั้นไปยาว: ถ้าสั้นสุดไม่พอดีช่วงเปิด ตัวที่ยาวกว่าก็ไม่พอดี
        if (t + lengths[0] * MIN + fitTailMs > w.end.getTime()) break;
        lengths.forEach((len, i) => {
          const endMs = t + len * MIN;
          if (endMs + fitTailMs > w.end.getTime()) return;
          const blocked = { start: new Date(t), end: new Date(endMs + bufferMs) };
          if (busy.some((b) => overlaps(blocked, b))) return;
          const perLength = found.get(t) ?? lengths.map(() => []);
          perLength[i].push(resource.id);
          found.set(t, perLength);
        });
      }
    }
  }

  return [...found.entries()]
    .toSorted(([a], [b]) => a - b)
    .map(([t, perLength]) => ({
      start: new Date(t),
      choices: perLength.flatMap((resourceIds, i) =>
        resourceIds.length === 0
          ? []
          : [
              {
                slots: i + 1,
                durationMin: lengths[i],
                end: new Date(t + lengths[i] * MIN),
                resourceIds,
              },
            ],
      ),
    }));
}
