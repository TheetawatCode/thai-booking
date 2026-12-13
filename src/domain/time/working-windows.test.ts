import { describe, expect, it } from "vitest";
import type { Interval } from "./intervals";
import { getOpenWindows, type WorkingHoursRule } from "./working-windows";

// 10 ธ.ค. 2026 เป็นวันพฤหัสบดี (weekday = 4)
const THU = "2026-12-10";
const rule = (over: Partial<WorkingHoursRule> = {}): WorkingHoursRule => ({
  weekday: 4,
  opensAt: "10:00",
  closesAt: "20:00",
  ...over,
});
// แสดงผลเป็นเวลาไทยเพื่อให้อ่านง่าย (UTC+7)
const bkk = (d: Date): string => {
  const t = new Date(d.getTime() + 7 * 3_600_000).toISOString();
  return `${t.slice(5, 10)} ${t.slice(11, 16)}`;
};
const show = (list: Interval[]) => list.map((w) => `${bkk(w.start)}→${bkk(w.end)}`);
const off = (startsAt: string, endsAt: string) => ({
  startsAt: new Date(startsAt),
  endsAt: new Date(endsAt),
});

describe("เวลาทำการของร้าน", () => {
  it("ร้านเปิด 10:00–20:00 ได้ช่วงเดียวตามเวลาไทย", () => {
    const out = getOpenWindows({ date: THU, shopHours: [rule()], timeOff: [] });
    expect(show(out)).toEqual(["12-10 10:00→12-10 20:00"]);
    expect(out[0].start.toISOString()).toBe("2026-12-10T03:00:00.000Z");
  });

  it("วันที่ร้านไม่มีกฎเวลาทำการ ถือว่าปิดทั้งวัน", () => {
    expect(getOpenWindows({ date: THU, shopHours: [rule({ weekday: 5 })], timeOff: [] })).toEqual(
      [],
    );
  });

  it("ร้านที่ไม่มีกฎเลยคือปิดตลอด", () => {
    expect(getOpenWindows({ date: THU, shopHours: [], timeOff: [] })).toEqual([]);
  });

  it("ช่วงพักกลางวันตัดช่วงทำการเป็นสองท่อน", () => {
    const out = getOpenWindows({
      date: THU,
      shopHours: [rule({ breakStart: "12:00", breakEnd: "13:00" })],
      timeOff: [],
    });
    expect(show(out)).toEqual(["12-10 10:00→12-10 12:00", "12-10 13:00→12-10 20:00"]);
  });

  it("ช่วงพักที่ชิดเวลาเปิดหรือปิดไม่ทิ้งช่วงว่างเปล่า", () => {
    const out = getOpenWindows({
      date: THU,
      shopHours: [rule({ breakStart: "10:00", breakEnd: "11:00" })],
      timeOff: [],
    });
    expect(show(out)).toEqual(["12-10 11:00→12-10 20:00"]);
  });

  it("ช่วงพักที่อยู่นอกเวลาทำการไม่มีผล", () => {
    const out = getOpenWindows({
      date: THU,
      shopHours: [rule({ breakStart: "21:00", breakEnd: "22:00" })],
      timeOff: [],
    });
    expect(show(out)).toEqual(["12-10 10:00→12-10 20:00"]);
  });

  it("ร้านที่แบ่งกะ (เช้า/บ่าย) ได้หลายช่วงในวันเดียว", () => {
    const out = getOpenWindows({
      date: THU,
      shopHours: [
        rule({ opensAt: "14:00", closesAt: "18:00" }),
        rule({ opensAt: "09:00", closesAt: "12:00" }),
      ],
      timeOff: [],
    });
    expect(show(out)).toEqual(["12-10 09:00→12-10 12:00", "12-10 14:00→12-10 18:00"]);
  });

  it("ปฏิเสธช่วงพักที่มีแค่เวลาเริ่มหรือแค่เวลาจบ", () => {
    expect(() =>
      getOpenWindows({ date: THU, shopHours: [rule({ breakStart: "12:00" })], timeOff: [] }),
    ).toThrow(RangeError);
    expect(() =>
      getOpenWindows({ date: THU, shopHours: [rule({ breakEnd: "13:00" })], timeOff: [] }),
    ).toThrow(RangeError);
  });

  it("ปฏิเสธกฎที่เวลาเปิดเท่ากับเวลาปิด", () => {
    expect(() =>
      getOpenWindows({
        date: THU,
        shopHours: [rule({ opensAt: "10:00", closesAt: "10:00" })],
        timeOff: [],
      }),
    ).toThrow(RangeError);
  });
});

describe("รวมเวลาร้านกับเวลาของ resource", () => {
  it("resource ที่มาสายกว่าและเลิกก่อนร้าน ใช้ส่วนที่ซ้อนกัน", () => {
    const out = getOpenWindows({
      date: THU,
      shopHours: [rule()],
      resourceHours: [rule({ opensAt: "12:00", closesAt: "18:00" })],
      timeOff: [],
    });
    expect(show(out)).toEqual(["12-10 12:00→12-10 18:00"]);
  });

  it("resource ที่ทำงานเกินเวลาร้านถูกตัดให้เหลือเท่าเวลาร้าน", () => {
    const out = getOpenWindows({
      date: THU,
      shopHours: [rule()],
      resourceHours: [rule({ opensAt: "08:00", closesAt: "22:00" })],
      timeOff: [],
    });
    expect(show(out)).toEqual(["12-10 10:00→12-10 20:00"]);
  });

  it("ช่วงพักของร้านและของ resource ถูกตัดออกทั้งคู่", () => {
    const out = getOpenWindows({
      date: THU,
      shopHours: [rule({ breakStart: "12:00", breakEnd: "13:00" })],
      resourceHours: [rule({ breakStart: "15:00", breakEnd: "16:00" })],
      timeOff: [],
    });
    expect(show(out)).toEqual([
      "12-10 10:00→12-10 12:00",
      "12-10 13:00→12-10 15:00",
      "12-10 16:00→12-10 20:00",
    ]);
  });

  it("resource ที่ไม่ได้ตั้งเวลาเองเลย ใช้เวลาของร้าน", () => {
    const base = { date: THU, shopHours: [rule()], timeOff: [] };
    expect(show(getOpenWindows({ ...base, resourceHours: [] }))).toEqual([
      "12-10 10:00→12-10 20:00",
    ]);
    expect(show(getOpenWindows({ ...base, resourceHours: null }))).toEqual([
      "12-10 10:00→12-10 20:00",
    ]);
  });

  it("resource ที่ตั้งเวลาไว้แล้วแต่ไม่มีกฎของวันนั้น คือหยุดวันนั้น", () => {
    const out = getOpenWindows({
      date: THU,
      shopHours: [rule()],
      resourceHours: [rule({ weekday: 1 })],
      timeOff: [],
    });
    expect(out).toEqual([]);
  });

  it("ร้านปิดวันนั้น แม้ resource มีกฎก็ไม่มีช่วงเปิด", () => {
    const out = getOpenWindows({
      date: THU,
      shopHours: [],
      resourceHours: [rule()],
      timeOff: [],
    });
    expect(out).toEqual([]);
  });
});

describe("วันหยุดและลางาน", () => {
  it("หยุดทั้งวันทำให้ไม่เหลือช่วงเปิด", () => {
    const out = getOpenWindows({
      date: THU,
      shopHours: [rule()],
      timeOff: [off("2026-12-09T17:00:00Z", "2026-12-10T17:00:00Z")], // 10 ธ.ค. ทั้งวัน (ไทย)
    });
    expect(out).toEqual([]);
  });

  it("หยุดครึ่งเช้า เหลือเฉพาะช่วงบ่าย", () => {
    const out = getOpenWindows({
      date: THU,
      shopHours: [rule()],
      timeOff: [off("2026-12-10T03:00:00Z", "2026-12-10T06:00:00Z")], // 10:00–13:00 ไทย
    });
    expect(show(out)).toEqual(["12-10 13:00→12-10 20:00"]);
  });

  it("หยุดครึ่งบ่าย เหลือเฉพาะช่วงเช้า", () => {
    const out = getOpenWindows({
      date: THU,
      shopHours: [rule()],
      timeOff: [off("2026-12-10T06:00:00Z", "2026-12-10T13:00:00Z")], // 13:00–20:00 ไทย
    });
    expect(show(out)).toEqual(["12-10 10:00→12-10 13:00"]);
  });

  it("ลางานหลายวันที่คลุมวันนั้นอยู่ ทำให้ไม่เหลือช่วงเปิด", () => {
    const out = getOpenWindows({
      date: THU,
      shopHours: [rule()],
      timeOff: [off("2026-12-08T00:00:00Z", "2026-12-15T00:00:00Z")],
    });
    expect(out).toEqual([]);
  });

  it("วันหยุดที่จบตอนร้านเปิดพอดี ไม่ตัดเวลาของร้าน", () => {
    const out = getOpenWindows({
      date: THU,
      shopHours: [rule()],
      timeOff: [off("2026-12-09T00:00:00Z", "2026-12-10T03:00:00Z")], // จบ 10:00 ไทยพอดี
    });
    expect(show(out)).toEqual(["12-10 10:00→12-10 20:00"]);
  });

  it("วันหยุดของวันอื่นไม่กระทบวันนี้", () => {
    const out = getOpenWindows({
      date: THU,
      shopHours: [rule()],
      timeOff: [off("2026-12-10T17:00:00Z", "2026-12-11T17:00:00Z")], // 11 ธ.ค.
    });
    expect(show(out)).toEqual(["12-10 10:00→12-10 20:00"]);
  });
});

describe("ร้านที่ปิดหลังเที่ยงคืน", () => {
  const court = rule({ opensAt: "16:00", closesAt: "01:00" });

  it("สนามเปิด 16:00–01:00 ได้ช่วงที่จบวันถัดไป", () => {
    const out = getOpenWindows({ date: THU, shopHours: [court], timeOff: [] });
    expect(show(out)).toEqual(["12-10 16:00→12-11 01:00"]);
    expect(out[0].end.toISOString()).toBe("2026-12-10T18:00:00.000Z");
  });

  it("ช่วงที่ข้ามคืนนับเป็นของวันที่เปิด ไม่โผล่ซ้ำในวันถัดไป", () => {
    const out = getOpenWindows({ date: "2026-12-11", shopHours: [court], timeOff: [] });
    expect(out).toEqual([]);
  });

  it("ข้ามปี: เปิด 31 ธ.ค. ปิด 1 ม.ค.", () => {
    const out = getOpenWindows({
      date: "2026-12-31",
      shopHours: [rule({ weekday: 4, opensAt: "16:00", closesAt: "01:00" })],
      timeOff: [],
    });
    expect(show(out)).toEqual(["12-31 16:00→01-01 01:00"]);
  });

  it("ช่วงพักหลังเที่ยงคืนอยู่ในวันถัดไปและตัดช่วงเปิดได้ถูกต้อง", () => {
    const out = getOpenWindows({
      date: THU,
      shopHours: [
        rule({ opensAt: "16:00", closesAt: "02:00", breakStart: "00:00", breakEnd: "00:30" }),
      ],
      timeOff: [],
    });
    expect(show(out)).toEqual(["12-10 16:00→12-11 00:00", "12-11 00:30→12-11 02:00"]);
  });

  it("ช่วงพักก่อนเที่ยงคืนของร้านที่ข้ามคืนยังอยู่ในวันเดิม", () => {
    const out = getOpenWindows({
      date: THU,
      shopHours: [
        rule({ opensAt: "16:00", closesAt: "01:00", breakStart: "20:00", breakEnd: "21:00" }),
      ],
      timeOff: [],
    });
    expect(show(out)).toEqual(["12-10 16:00→12-10 20:00", "12-10 21:00→12-11 01:00"]);
  });

  it("ปิดเที่ยงคืนพอดี (00:00) คือสิ้นวันเดียวกัน", () => {
    const out = getOpenWindows({
      date: THU,
      shopHours: [rule({ opensAt: "10:00", closesAt: "00:00" })],
      timeOff: [],
    });
    expect(show(out)).toEqual(["12-10 10:00→12-11 00:00"]);
  });

  it("วันหยุดของวันถัดไปตัดช่วงหลังเที่ยงคืนของคืนก่อนหน้า", () => {
    const out = getOpenWindows({
      date: THU,
      shopHours: [court],
      timeOff: [off("2026-12-10T17:00:00Z", "2026-12-11T17:00:00Z")], // 11 ธ.ค. ทั้งวัน (ไทย)
    });
    expect(show(out)).toEqual(["12-10 16:00→12-11 00:00"]);
  });

  it("resource ที่เลิกก่อนร้านที่ข้ามคืน ใช้ส่วนที่ซ้อนกัน", () => {
    const out = getOpenWindows({
      date: THU,
      shopHours: [court],
      resourceHours: [rule({ opensAt: "18:00", closesAt: "23:00" })],
      timeOff: [],
    });
    expect(show(out)).toEqual(["12-10 18:00→12-10 23:00"]);
  });
});

describe("เขตเวลาของร้าน", () => {
  it("คิดตามเขตเวลาที่ส่งเข้ามา (ค่าเริ่มต้น Asia/Bangkok)", () => {
    const out = getOpenWindows({ date: THU, shopHours: [rule()], timeOff: [], tz: "UTC" });
    expect(out[0].start.toISOString()).toBe("2026-12-10T10:00:00.000Z");
  });
});
