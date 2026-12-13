import { describe, expect, it } from "vitest";
import {
  getAvailableSlots,
  totalDurationMin,
  type AvailableSlot,
  type ExistingBooking,
  type SlotInput,
  type SlotService,
  type SlotWorkingHours,
} from "./slots";
import { instantAt } from "./tz";

// 10 ธ.ค. 2026 เป็นวันพฤหัสบดี (weekday = 4), 14 ธ.ค. 2026 เป็นวันจันทร์ (weekday = 1)
const THU = "2026-12-10";
const MON = "2026-12-14";
const TUE = "2026-12-15";

// แสดงผลเป็นเวลาไทย (UTC+7) เพื่อให้อ่านง่าย
const bkk = (d: Date): string => {
  const t = new Date(d.getTime() + 7 * 3_600_000).toISOString();
  return `${t.slice(5, 10)} ${t.slice(11, 16)}`;
};
const hm = (d: Date): string => bkk(d).slice(6);
const starts = (slots: AvailableSlot[]) => slots.map((s) => hm(s.start));
const startsWithDay = (slots: AvailableSlot[]) => slots.map((s) => bkk(s.start));
const at = (date: string, time: string) => instantAt(date, time);

const fixed = (over: Partial<SlotService> = {}): SlotService => ({
  durationMin: 60,
  bufferAfterMin: 0,
  mode: "FIXED",
  ...over,
});

const shop = (over: Partial<SlotWorkingHours> = {}): SlotWorkingHours => ({
  weekday: 4,
  opensAt: "10:00",
  closesAt: "20:00",
  ...over,
});

const booking = (
  start: string,
  end: string,
  over: Partial<ExistingBooking> = {},
  date: string = THU,
): ExistingBooking => ({
  resourceId: "r1",
  status: "CONFIRMED",
  blockedRange: { start: at(date, start), end: at(date, end) },
  ...over,
});

// ค่าตั้งต้น: ร้านเปิด 10:00–20:00 จุดเริ่มทุก 30 นาที และ now = วันก่อนหน้า (ไม่ตัดอะไรเพราะ lead)
function input(over: Partial<SlotInput> = {}): SlotInput {
  return {
    tenant: {
      timezone: "Asia/Bangkok",
      bookingPolicy: { slotIntervalMin: 30, minLeadMin: 0, maxAdvanceDays: 30 },
    },
    service: fixed(),
    options: [],
    resourceId: "r1",
    resources: [{ id: "r1" }],
    date: THU,
    now: new Date("2026-12-09T00:00:00Z"),
    workingHours: [shop()],
    timeOff: [],
    existingBookings: [],
    ...over,
  };
}

const withPolicy = (policy: Partial<SlotInput["tenant"]["bookingPolicy"]>): Partial<SlotInput> => ({
  tenant: {
    timezone: "Asia/Bangkok",
    bookingPolicy: { slotIntervalMin: 30, minLeadMin: 0, maxAdvanceDays: 30, ...policy },
  },
});

describe("ระยะเวลารวมของบริการ", () => {
  it("ระยะเวลารวม = ระยะเวลาบริการ + ระยะเวลาเพิ่มของทุกตัวเลือก", () => {
    expect(
      totalDurationMin(fixed({ durationMin: 45 }), [
        { kind: "VARIANT", extraDurationMin: 30 },
        { kind: "ADDON", extraDurationMin: 15 },
      ]),
    ).toBe(90);
  });

  it("ไม่มีตัวเลือก ระยะเวลาเท่ากับของบริการ", () => {
    expect(totalDurationMin(fixed({ durationMin: 45 }), [])).toBe(45);
  });
});

describe("getAvailableSlots: บริการแบบ FIXED", () => {
  it("ร้านเปิด 10:00–20:00 บริการ 60 นาที ได้จุดเริ่มทุก 30 นาทีตั้งแต่ 10:00 ถึง 19:00", () => {
    const out = getAvailableSlots(input());
    expect(starts(out)).toHaveLength(19);
    expect(starts(out)[0]).toBe("10:00");
    expect(starts(out).at(-1)).toBe("19:00");
  });

  it("แต่ละ slot บอกเวลาจบ ระยะเวลา และ resource ที่ว่าง", () => {
    const [first] = getAvailableSlots(input());
    expect(first.start.toISOString()).toBe("2026-12-10T03:00:00.000Z");
    expect(first.choices).toEqual([
      { slots: 1, durationMin: 60, end: at(THU, "11:00"), resourceIds: ["r1"] },
    ]);
  });

  it("นัดสุดท้ายของวันจบพอดีเวลาปิดได้ แต่เลยเวลาปิดไม่ได้", () => {
    const out = starts(getAvailableSlots(input()));
    expect(out).toContain("19:00");
    expect(out).not.toContain("19:30");
  });

  it("buffer หลังนัดสุดท้ายเลยเวลาปิดได้ (ค่าเริ่มต้น)", () => {
    const out = starts(getAvailableSlots(input({ service: fixed({ bufferAfterMin: 15 }) })));
    expect(out.at(-1)).toBe("19:00");
  });

  it("ถ้าตั้งไม่ให้ buffer เลยเวลาปิด นัดพร้อม buffer ต้องจบภายในเวลาปิด", () => {
    const out = starts(
      getAvailableSlots(
        input({
          service: fixed({ bufferAfterMin: 15 }),
          ...withPolicy({ bufferMayExceedClose: false }),
        }),
      ),
    );
    expect(out.at(-1)).toBe("18:30");
  });

  it("ตัวเลือกแบบ VARIANT และ ADDON เพิ่มระยะเวลา ทำให้นัดสุดท้ายเริ่มเร็วขึ้น", () => {
    const out = getAvailableSlots(
      input({
        options: [
          { kind: "VARIANT", extraDurationMin: 30 },
          { kind: "ADDON", extraDurationMin: 15 },
        ],
      }),
    );
    const last = out.at(-1)!;
    expect(hm(last.start)).toBe("18:00");
    expect(last.choices[0].durationMin).toBe(105);
    expect(hm(last.choices[0].end)).toBe("19:45");
  });

  it("ช่วงพักกลางวัน 12:00–13:00 ตัดจุดที่ทับช่วงพักออก", () => {
    const out = starts(
      getAvailableSlots(
        input({ workingHours: [shop({ breakStart: "12:00", breakEnd: "13:00" })] }),
      ),
    );
    expect(out).toContain("11:00");
    expect(out).not.toContain("11:30");
    expect(out).not.toContain("12:00");
    expect(out).not.toContain("12:30");
    expect(out).toContain("13:00");
  });

  it("วันที่ร้านไม่มีเวลาทำการ ไม่มี slot", () => {
    expect(getAvailableSlots(input({ workingHours: [shop({ weekday: 5 })] }))).toEqual([]);
  });

  it("วันหยุดทั้งวัน ไม่มี slot", () => {
    const out = getAvailableSlots(
      input({ timeOff: [{ startsAt: at(THU, "00:00"), endsAt: at("2026-12-11", "00:00") }] }),
    );
    expect(out).toEqual([]);
  });

  it("หยุดครึ่งเช้า (ถึง 14:00) เหลือ slot เฉพาะช่วงบ่าย", () => {
    const out = starts(
      getAvailableSlots(
        input({ timeOff: [{ startsAt: at(THU, "00:00"), endsAt: at(THU, "14:00") }] }),
      ),
    );
    expect(out[0]).toBe("14:00");
  });

  it("จุดเริ่มเรียงตามตารางเวลาของวัน แม้ช่วงเปิดเริ่มไม่ตรงตาราง (หยุดถึง 10:10 → เริ่ม 10:30)", () => {
    const out = starts(
      getAvailableSlots(
        input({ timeOff: [{ startsAt: at(THU, "09:00"), endsAt: at(THU, "10:10") }] }),
      ),
    );
    expect(out[0]).toBe("10:30");
  });

  it("ลางานของ resource ตัวอื่นไม่กระทบ resource นี้", () => {
    const out = getAvailableSlots(
      input({
        timeOff: [{ resourceId: "r2", startsAt: at(THU, "00:00"), endsAt: at(THU, "23:00") }],
      }),
    );
    expect(out).toHaveLength(19);
  });

  it("เวลาทำการของ resource เองจำกัดช่วงที่จองได้", () => {
    const out = starts(
      getAvailableSlots(
        input({
          workingHours: [shop(), shop({ resourceId: "r1", opensAt: "13:00", closesAt: "17:00" })],
        }),
      ),
    );
    expect(out[0]).toBe("13:00");
    expect(out.at(-1)).toBe("16:00");
  });

  it("ข้ามปี: เปิด 31 ธ.ค. 20:00–02:00 จุดเริ่มหลังเที่ยงคืนเป็นวันที่ 1 ม.ค. ของปีถัดไป", () => {
    // 31 ธ.ค. 2026 เป็นวันพฤหัสบดี
    const out = getAvailableSlots(
      input({
        date: "2026-12-31",
        workingHours: [shop({ opensAt: "20:00", closesAt: "02:00" })],
      }),
    );
    expect(startsWithDay(out)).toContain("01-01 00:00");
    expect(out.at(-1)!.start.toISOString()).toBe("2026-12-31T18:00:00.000Z");
  });
});

describe("getAvailableSlots: ตัดช่วงที่ชนกับนัดเดิม", () => {
  it("นัด CONFIRMED 12:00–13:00 ตัดจุดที่ทับ แต่จุดที่จบ 12:00 หรือเริ่ม 13:00 ยังว่าง", () => {
    const out = starts(getAvailableSlots(input({ existingBookings: [booking("12:00", "13:00")] })));
    expect(out).toContain("11:00");
    expect(out).not.toContain("11:30");
    expect(out).not.toContain("12:00");
    expect(out).not.toContain("12:30");
    expect(out).toContain("13:00");
  });

  it("นัด PENDING ก็บังช่วงเวลาเหมือนกัน", () => {
    const out = starts(
      getAvailableSlots(
        input({ existingBookings: [booking("12:00", "13:00", { status: "PENDING" })] }),
      ),
    );
    expect(out).not.toContain("12:00");
  });

  it.each(["CANCELLED", "COMPLETED", "NO_SHOW"] as const)("นัดสถานะ %s ไม่บังช่วงเวลา", (status) => {
    const out = getAvailableSlots(
      input({ existingBookings: [booking("12:00", "13:00", { status })] }),
    );
    expect(out).toHaveLength(19);
  });

  it("นัดของ resource อื่นไม่บังช่วงเวลาของ resource นี้", () => {
    const out = getAvailableSlots(
      input({ existingBookings: [booking("12:00", "13:00", { resourceId: "r2" })] }),
    );
    expect(out).toHaveLength(19);
  });

  it("buffer ของนัดเดิม (อยู่ใน blockedRange) บังจุดที่เริ่มระหว่าง buffer", () => {
    // นัดเดิม 12:00–13:00 + buffer 15 นาที → blockedRange 12:00–13:15
    const out = starts(getAvailableSlots(input({ existingBookings: [booking("12:00", "13:15")] })));
    expect(out).not.toContain("13:00");
    expect(out).toContain("13:30");
  });

  it("buffer ของนัดใหม่ห้ามทับนัดถัดไป", () => {
    const out = starts(
      getAvailableSlots(
        input({
          service: fixed({ bufferAfterMin: 15 }),
          existingBookings: [booking("12:00", "13:00")],
        }),
      ),
    );
    // 11:00–12:00 + buffer = 11:00–12:15 ชนนัด 12:00
    expect(out).not.toContain("11:00");
    expect(out).toContain("10:30");
  });
});

describe("getAvailableSlots: minLeadMin / maxAdvanceDays", () => {
  it("now อยู่กลางวัน (13:10) จุดที่ผ่านไปแล้วหายไป เหลือตั้งแต่ 13:30", () => {
    const out = starts(getAvailableSlots(input({ now: at(THU, "13:10") })));
    expect(out[0]).toBe("13:30");
  });

  it("now กลางวันรวมกับ minLeadMin 120 นาที เหลือตั้งแต่ 15:30", () => {
    const out = starts(
      getAvailableSlots(input({ now: at(THU, "13:10"), ...withPolicy({ minLeadMin: 120 }) })),
    );
    expect(out[0]).toBe("15:30");
  });

  it("ขอบพอดีของ minLeadMin: now 12:00 + 120 นาที จองเวลา 14:00 ได้ แต่ 13:30 ไม่ได้", () => {
    const out = starts(
      getAvailableSlots(input({ now: at(THU, "12:00"), ...withPolicy({ minLeadMin: 120 }) })),
    );
    expect(out[0]).toBe("14:00");
    expect(out).not.toContain("13:30");
  });

  it("now = 23:30 UTC ของวันก่อนหน้า (= 06:30 วันนี้ในไทย) ยังจองได้ครบทั้งวัน", () => {
    const out = getAvailableSlots(input({ now: new Date("2026-12-09T23:30:00Z") }));
    expect(out).toHaveLength(19);
    expect(starts(out)[0]).toBe("10:00");
  });

  it("วันที่ผ่านไปแล้วไม่มี slot", () => {
    expect(getAvailableSlots(input({ now: new Date("2026-12-11T00:00:00Z") }))).toEqual([]);
  });

  it("maxAdvanceDays: จองได้ถึง now + จำนวนวันพอดี (รวมขอบ)", () => {
    // now = พฤ. 10:00 + 1 วัน → ศ. 10:00
    const out = starts(
      getAvailableSlots(
        input({
          date: "2026-12-11",
          workingHours: [shop({ weekday: 5 })],
          now: at(THU, "10:00"),
          ...withPolicy({ maxAdvanceDays: 1 }),
        }),
      ),
    );
    expect(out).toEqual(["10:00"]);
  });

  it("วันที่ไกลเกิน maxAdvanceDays ไม่มี slot", () => {
    const out = getAvailableSlots(
      input({ now: new Date("2026-11-01T00:00:00Z"), ...withPolicy({ maxAdvanceDays: 30 }) }),
    );
    expect(out).toEqual([]);
  });
});

describe("getAvailableSlots: ร้านที่ปิดหลังเที่ยงคืน (สนามแบด 16:00–01:00)", () => {
  const court = (weekday: number): SlotWorkingHours => ({
    weekday,
    opensAt: "16:00",
    closesAt: "01:00",
  });
  const lateNight = (over: Partial<SlotInput> = {}) =>
    input({
      date: MON,
      service: fixed({ durationMin: 30 }),
      workingHours: [court(1), court(2)],
      now: new Date("2026-12-13T00:00:00Z"),
      ...over,
    });

  it("จุดเริ่ม 00:00 และ 00:30 หลังเที่ยงคืนแสดงอยู่ในวันจันทร์ (วันที่เปิด)", () => {
    const out = startsWithDay(getAvailableSlots(lateNight()));
    expect(out[0]).toBe("12-14 16:00");
    expect(out).toContain("12-15 00:00");
    expect(out.at(-1)).toBe("12-15 00:30");
  });

  it("วันอังคารไม่มีจุดเริ่ม 00:00 และ 00:30 ของคืนวันจันทร์ซ้ำ", () => {
    const out = startsWithDay(getAvailableSlots(lateNight({ date: TUE })));
    expect(out[0]).toBe("12-15 16:00");
    expect(out).not.toContain("12-15 00:00");
    expect(out).not.toContain("12-15 00:30");
    expect(out.at(-1)).toBe("12-16 00:30");
  });

  it("ถ้า now เลยเที่ยงคืนวันจันทร์ไปแล้ว (00:10 วันอังคาร) จุด 00:30 ยังอยู่ในวันจันทร์", () => {
    const out = startsWithDay(getAvailableSlots(lateNight({ now: at(TUE, "00:10") })));
    expect(out).toEqual(["12-15 00:30"]);
  });

  it("นัดหลังเที่ยงคืนของคืนวันจันทร์บังจุด 00:00 ของวันจันทร์", () => {
    const out = startsWithDay(
      getAvailableSlots(lateNight({ existingBookings: [booking("00:00", "00:30", {}, TUE)] })),
    );
    expect(out).not.toContain("12-15 00:00");
    expect(out).toContain("12-15 00:30");
  });
});

describe("getAvailableSlots: resource แบบ ANY", () => {
  const twoStaff = (over: Partial<SlotInput> = {}) =>
    input({
      resourceId: "ANY",
      resources: [{ id: "a" }, { id: "b" }],
      workingHours: [
        shop(),
        shop({ resourceId: "a", opensAt: "10:00", closesAt: "14:00" }),
        shop({ resourceId: "b", opensAt: "13:00", closesAt: "20:00" }),
      ],
      ...over,
    });
  const slotAt = (slots: AvailableSlot[], time: string) => slots.find((s) => hm(s.start) === time);

  it("รวมจุดเริ่มของทุก resource และบอกว่า resource ไหนว่างบ้าง", () => {
    const out = getAvailableSlots(twoStaff());
    expect(starts(out)[0]).toBe("10:00");
    expect(starts(out).at(-1)).toBe("19:00");
    expect(slotAt(out, "10:00")!.choices[0].resourceIds).toEqual(["a"]);
    expect(slotAt(out, "13:00")!.choices[0].resourceIds).toEqual(["a", "b"]);
    expect(slotAt(out, "15:00")!.choices[0].resourceIds).toEqual(["b"]);
  });

  it("จุดที่มี resource ว่างอย่างน้อย 1 ตัวถือว่าว่าง", () => {
    const out = getAvailableSlots(
      twoStaff({ existingBookings: [booking("13:00", "14:00", { resourceId: "a" })] }),
    );
    expect(slotAt(out, "13:00")!.choices[0].resourceIds).toEqual(["b"]);
  });

  it("จุดที่ทุก resource ไม่ว่างหายไป", () => {
    const out = getAvailableSlots(
      twoStaff({
        existingBookings: [
          booking("13:00", "14:00", { resourceId: "a" }),
          booking("13:00", "14:00", { resourceId: "b" }),
        ],
      }),
    );
    expect(slotAt(out, "13:00")).toBeUndefined();
  });

  it("เลือก resource ที่ทำบริการนี้ไม่ได้ (ไม่อยู่ในรายการ) ไม่มี slot", () => {
    expect(getAvailableSlots(twoStaff({ resourceId: "c" }))).toEqual([]);
  });

  it("เลือก resource ตัวเดียว ได้เฉพาะเวลาของตัวนั้น", () => {
    const out = starts(getAvailableSlots(twoStaff({ resourceId: "b" })));
    expect(out[0]).toBe("13:00");
  });

  it("ANY แต่ไม่มี resource ที่ทำบริการนี้ได้เลย ไม่มี slot", () => {
    expect(getAvailableSlots(twoStaff({ resources: [] }))).toEqual([]);
  });
});

describe("getAvailableSlots: บริการแบบ MULTI_SLOT (คอร์ต)", () => {
  const courtHire = (over: Partial<SlotService> = {}): SlotService => ({
    durationMin: 60,
    bufferAfterMin: 0,
    mode: "MULTI_SLOT",
    slotStepMin: 60,
    maxSlots: 3,
    ...over,
  });
  const court = (over: Partial<SlotInput> = {}) =>
    input({
      date: MON,
      service: courtHire(),
      workingHours: [{ weekday: 1, opensAt: "16:00", closesAt: "01:00" }],
      now: new Date("2026-12-13T00:00:00Z"),
      ...over,
    });
  const slotAt = (slots: AvailableSlot[], label: string) =>
    slots.find((s) => bkk(s.start) === label);
  const hours = (slot: AvailableSlot | undefined) => slot?.choices.map((c) => c.slots);

  it("คืนตัวเลือก 1..maxSlots ชั่วโมงที่จองต่อเนื่องได้ พร้อมเวลาจบ", () => {
    const out = getAvailableSlots(court());
    const s = slotAt(out, "12-14 16:00")!;
    expect(s.choices.map((c) => [c.slots, c.durationMin, bkk(c.end)])).toEqual([
      [1, 60, "12-14 17:00"],
      [2, 120, "12-14 18:00"],
      [3, 180, "12-14 19:00"],
    ]);
  });

  it("ใกล้เวลาปิด (01:00) จำนวนชั่วโมงที่เลือกได้ลดลง และ 00:00 ยังเป็นของวันจันทร์", () => {
    const out = getAvailableSlots(court());
    expect(hours(slotAt(out, "12-14 22:00"))).toEqual([1, 2, 3]);
    expect(hours(slotAt(out, "12-14 23:00"))).toEqual([1, 2]);
    expect(hours(slotAt(out, "12-15 00:00"))).toEqual([1]);
    expect(slotAt(out, "12-15 00:30")).toBeUndefined();
  });

  it("นัดที่อยู่ข้างหน้าจำกัดจำนวนชั่วโมงต่อเนื่อง", () => {
    const out = getAvailableSlots(
      court({ existingBookings: [booking("18:00", "19:00", {}, MON)] }),
    );
    expect(hours(slotAt(out, "12-14 16:00"))).toEqual([1, 2]);
    expect(hours(slotAt(out, "12-14 17:00"))).toEqual([1]);
    expect(slotAt(out, "12-14 17:30")).toBeUndefined();
    expect(hours(slotAt(out, "12-14 19:00"))).toEqual([1, 2, 3]);
  });

  it("แบบ ANY แต่ละจำนวนชั่วโมงบอก resource ที่ว่างแยกกัน", () => {
    const out = getAvailableSlots(
      court({
        resourceId: "ANY",
        resources: [{ id: "c1" }, { id: "c2" }],
        existingBookings: [booking("18:00", "19:00", { resourceId: "c1" }, MON)],
      }),
    );
    const s = slotAt(out, "12-14 16:00")!;
    expect(s.choices.map((c) => [c.slots, c.resourceIds])).toEqual([
      [1, ["c1", "c2"]],
      [2, ["c1", "c2"]],
      [3, ["c2"]],
    ]);
  });

  it("ช่วงต่อเพิ่มใช้ slotStepMin ต่อจาก durationMin (60 + 30 + 30)", () => {
    const out = getAvailableSlots(court({ service: courtHire({ slotStepMin: 30 }) }));
    expect(slotAt(out, "12-14 16:00")!.choices.map((c) => c.durationMin)).toEqual([60, 90, 120]);
  });

  it("ไม่ได้ตั้ง maxSlots ถือว่าจองได้ 1 ช่วง", () => {
    const out = getAvailableSlots(court({ service: courtHire({ maxSlots: null }) }));
    expect(hours(slotAt(out, "12-14 16:00"))).toEqual([1]);
  });

  it("ไม่ได้ตั้ง slotStepMin ใช้ durationMin เป็นความยาวต่อช่วง", () => {
    const out = getAvailableSlots(court({ service: courtHire({ slotStepMin: null }) }));
    expect(slotAt(out, "12-14 16:00")!.choices.map((c) => c.durationMin)).toEqual([60, 120, 180]);
  });
});

describe("getAvailableSlots: ตรวจค่าที่ผิด", () => {
  it("ปฏิเสธ slotIntervalMin ที่ไม่ใช่จำนวนเต็มบวก", () => {
    expect(() => getAvailableSlots(input(withPolicy({ slotIntervalMin: 0 })))).toThrow(RangeError);
  });

  it("ปฏิเสธระยะเวลารวมที่ไม่มากกว่า 0", () => {
    expect(() => getAvailableSlots(input({ service: fixed({ durationMin: 0 }) }))).toThrow(
      RangeError,
    );
  });

  it("ปฏิเสธ maxSlots ที่น้อยกว่า 1", () => {
    expect(() =>
      getAvailableSlots(
        input({ service: { ...fixed(), mode: "MULTI_SLOT", slotStepMin: 60, maxSlots: 0 } }),
      ),
    ).toThrow(RangeError);
  });

  it("ปฏิเสธ slotStepMin ที่ไม่ใช่จำนวนเต็มบวก", () => {
    expect(() =>
      getAvailableSlots(
        input({ service: { ...fixed(), mode: "MULTI_SLOT", slotStepMin: -30, maxSlots: 2 } }),
      ),
    ).toThrow(RangeError);
  });
});
