import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { BOOKING_STATUSES, isActive } from "../booking/status";
import { overlaps, type Interval } from "./intervals";
import { getAvailableSlots, type SlotInput, type SlotWorkingHours } from "./slots";
import { addDays, instantAt, minutesToHm, startOfDay, weekdayOf } from "./tz";
import { getOpenWindows } from "./working-windows";

// seed คงที่: ผลเหมือนเดิมทุกครั้งที่รัน (ถ้าพังจะได้ตัวอย่างเดิมซ้ำเสมอ)
const RUN = { seed: 20261213, numRuns: 400 } as const;
const MIN = 60_000;
const RESOURCE_IDS = ["r1", "r2", "r3"] as const;

const hmArb = fc.integer({ min: 0, max: 47 }).map((i) => minutesToHm(i * 30));
const dateArb = fc.integer({ min: 0, max: 40 }).map((i) => addDays("2026-12-01", i));

function ruleArb() {
  return fc
    .record({
      opensAt: hmArb,
      closesAt: hmArb,
      hasBreak: fc.boolean(),
      breakStart: hmArb,
      breakEnd: hmArb,
      dayShift: fc.constantFrom(0, 0, -1), // บางกฎเป็นของวันก่อนหน้า (ทดสอบว่าช่วงข้ามคืนไม่รั่ว)
    })
    .filter((r) => r.opensAt !== r.closesAt && r.breakStart !== r.breakEnd);
}

const inputArb = fc
  .record({
    date: dateArb,
    resourceCount: fc.integer({ min: 1, max: 3 }),
    pickAny: fc.boolean(),
    pickIndex: fc.integer({ min: 0, max: 2 }),
    shopRules: fc.array(ruleArb(), { minLength: 1, maxLength: 3 }),
    resourceRules: fc.array(fc.record({ rule: ruleArb(), owner: fc.integer({ min: 0, max: 2 }) }), {
      maxLength: 3,
    }),
    timeOff: fc.array(
      fc.record({
        from: fc.integer({ min: -1440, max: 2880 }),
        length: fc.integer({ min: 15, max: 600 }),
        owner: fc.integer({ min: -1, max: 2 }), // -1 = ทั้งร้าน
      }),
      { maxLength: 3 },
    ),
    bookings: fc.array(
      fc.record({
        from: fc.integer({ min: -96, max: 192 }).map((i) => i * 15),
        length: fc.integer({ min: 1, max: 16 }).map((i) => i * 15),
        owner: fc.integer({ min: 0, max: 2 }),
        status: fc.constantFrom(...BOOKING_STATUSES),
      }),
      { maxLength: 10 },
    ),
    mode: fc.constantFrom("FIXED" as const, "MULTI_SLOT" as const),
    durationMin: fc.integer({ min: 1, max: 12 }).map((i) => i * 15),
    bufferAfterMin: fc.constantFrom(0, 10, 15, 30),
    slotStepMin: fc.constantFrom(null, 30, 60),
    maxSlots: fc.constantFrom(null, 1, 2, 3, 4),
    extras: fc.array(
      fc.integer({ min: 0, max: 4 }).map((i) => i * 15),
      { maxLength: 2 },
    ),
    slotIntervalMin: fc.constantFrom(10, 15, 30, 60),
    minLeadMin: fc.integer({ min: 0, max: 300 }),
    maxAdvanceDays: fc.integer({ min: 0, max: 10 }),
    bufferMayExceedClose: fc.constantFrom(undefined, true, false),
    nowOffsetMin: fc.integer({ min: -4320, max: 2880 }),
  })
  .map((g): SlotInput => {
    const ids = RESOURCE_IDS.slice(0, g.resourceCount);
    const base = startOfDay(g.date).getTime();
    const toRule = (
      r: {
        opensAt: string;
        closesAt: string;
        hasBreak: boolean;
        breakStart: string;
        breakEnd: string;
        dayShift: number;
      },
      resourceId: string | null,
    ): SlotWorkingHours => ({
      weekday: weekdayOf(addDays(g.date, r.dayShift)),
      opensAt: r.opensAt,
      closesAt: r.closesAt,
      breakStart: r.hasBreak ? r.breakStart : null,
      breakEnd: r.hasBreak ? r.breakEnd : null,
      resourceId,
    });
    return {
      tenant: {
        timezone: "Asia/Bangkok",
        bookingPolicy: {
          slotIntervalMin: g.slotIntervalMin,
          minLeadMin: g.minLeadMin,
          maxAdvanceDays: g.maxAdvanceDays,
          bufferMayExceedClose: g.bufferMayExceedClose,
        },
      },
      service: {
        mode: g.mode,
        durationMin: g.durationMin,
        bufferAfterMin: g.bufferAfterMin,
        slotStepMin: g.slotStepMin,
        maxSlots: g.maxSlots,
      },
      options: g.extras.map((extraDurationMin) => ({ kind: "ADDON", extraDurationMin })),
      resourceId: g.pickAny ? "ANY" : ids[g.pickIndex % ids.length],
      resources: ids.map((id) => ({ id })),
      date: g.date,
      now: new Date(base + g.nowOffsetMin * MIN),
      workingHours: [
        ...g.shopRules.map((r) => toRule(r, null)),
        ...g.resourceRules.map((r) => toRule(r.rule, RESOURCE_IDS[r.owner])),
      ],
      timeOff: g.timeOff.map((t) => ({
        resourceId: t.owner < 0 ? null : RESOURCE_IDS[t.owner],
        startsAt: new Date(base + t.from * MIN),
        endsAt: new Date(base + (t.from + t.length) * MIN),
      })),
      existingBookings: g.bookings.map((b) => ({
        resourceId: RESOURCE_IDS[b.owner],
        status: b.status,
        blockedRange: {
          start: new Date(base + b.from * MIN),
          end: new Date(base + (b.from + b.length) * MIN),
        },
      })),
    };
  });

/** ช่วงเปิดของ resource ตัวหนึ่ง คำนวณแยกด้วย getOpenWindows (ใช้เป็นคำตอบอ้างอิง) */
function windowsOf(input: SlotInput, resourceId: string): Interval[] {
  const resourceHours = input.workingHours.filter((w) => w.resourceId === resourceId);
  return getOpenWindows({
    date: input.date,
    shopHours: input.workingHours.filter((w) => w.resourceId == null),
    resourceHours,
    timeOff: input.timeOff.filter((t) => t.resourceId == null || t.resourceId === resourceId),
    tz: input.tenant.timezone,
  });
}

const inside = (x: Interval, windows: Interval[]) =>
  windows.some((w) => w.start.getTime() <= x.start.getTime() && x.end.getTime() <= w.end.getTime());

describe("getAvailableSlots (property-based)", () => {
  it("slot ที่คืนมาไม่ชนกับนัด PENDING/CONFIRMED ของ resource นั้นเลย", () => {
    fc.assert(
      fc.property(inputArb, (input) => {
        const active = input.existingBookings.filter((b) => isActive(b.status));
        for (const slot of getAvailableSlots(input)) {
          for (const choice of slot.choices) {
            const blocked = {
              start: slot.start,
              end: new Date(choice.end.getTime() + input.service.bufferAfterMin * MIN),
            };
            for (const rid of choice.resourceIds) {
              for (const b of active.filter((x) => x.resourceId === rid)) {
                expect(overlaps(blocked, b.blockedRange)).toBe(false);
              }
            }
          }
        }
      }),
      RUN,
    );
  });

  it("slot ที่คืนมาอยู่ในเวลาทำการของ resource นั้นเสมอ (ตัวบริการไม่เลยเวลาปิด)", () => {
    fc.assert(
      fc.property(inputArb, (input) => {
        const strict = input.tenant.bookingPolicy.bufferMayExceedClose === false;
        for (const slot of getAvailableSlots(input)) {
          for (const choice of slot.choices) {
            const tail = strict ? input.service.bufferAfterMin * MIN : 0;
            const span = { start: slot.start, end: new Date(choice.end.getTime() + tail) };
            for (const rid of choice.resourceIds) {
              expect(inside(span, windowsOf(input, rid))).toBe(true);
            }
          }
        }
      }),
      RUN,
    );
  });

  it("slot อยู่ในช่วง [now + minLeadMin, now + maxAdvanceDays] และ resource อยู่ในรายการที่ขอ", () => {
    fc.assert(
      fc.property(inputArb, (input) => {
        const { minLeadMin, maxAdvanceDays } = input.tenant.bookingPolicy;
        const now = input.now.getTime();
        const allowed =
          input.resourceId === "ANY" ? input.resources.map((r) => r.id) : [input.resourceId];
        const slots = getAvailableSlots(input);
        for (const [i, slot] of slots.entries()) {
          expect(slot.start.getTime()).toBeGreaterThanOrEqual(now + minLeadMin * MIN);
          expect(slot.start.getTime()).toBeLessThanOrEqual(now + maxAdvanceDays * 1440 * MIN);
          if (i > 0) expect(slot.start.getTime()).toBeGreaterThan(slots[i - 1].start.getTime());
          expect(slot.choices.length).toBeGreaterThan(0);
          for (const choice of slot.choices) {
            expect(choice.resourceIds.length).toBeGreaterThan(0);
            for (const rid of choice.resourceIds) expect(allowed).toContain(rid);
          }
        }
      }),
      RUN,
    );
  });

  it("เพิ่มนัดเข้าไปไม่ทำให้ได้ slot ใหม่ที่ไม่เคยมี (นัดตัด slot ได้อย่างเดียว)", () => {
    fc.assert(
      fc.property(inputArb, (input) => {
        const free = new Set(
          getAvailableSlots({ ...input, existingBookings: [] }).map((s) => s.start.getTime()),
        );
        for (const slot of getAvailableSlots(input)) {
          expect(free.has(slot.start.getTime())).toBe(true);
        }
      }),
      RUN,
    );
  });

  it("จุดเริ่มอยู่บนตารางทุก slotIntervalMin นับจากเที่ยงคืนของวันที่เปิด", () => {
    fc.assert(
      fc.property(inputArb, (input) => {
        const anchor = instantAt(input.date, "00:00").getTime();
        const step = input.tenant.bookingPolicy.slotIntervalMin * MIN;
        for (const slot of getAvailableSlots(input)) {
          expect((slot.start.getTime() - anchor) % step).toBe(0);
        }
      }),
      RUN,
    );
  });
});
