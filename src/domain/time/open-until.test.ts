import { describe, expect, it } from "vitest";

import { openUntil } from "./open-until";
import { instantAt } from "./tz";
import type { WorkingHoursRule } from "./working-windows";

const everyDay = (opensAt: string, closesAt: string, extra: Partial<WorkingHoursRule> = {}) =>
  [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, opensAt, closesAt, ...extra }));

// พฤ. 17 ธ.ค. 2026 เป็นวันพฤหัสบดี
const THU = "2026-12-17";
const FRI = "2026-12-18";

describe("openUntil: ข้อความ “เปิดถึง HH:MM” จากเวลาทำการจริง", () => {
  const court = everyDay("16:00", "01:00");

  it("คอร์ตเปิด 16:00–01:00 ตอน 20:00 เปิดถึง 01:00", () => {
    const r = openUntil({ shopHours: court, timeOff: [], now: instantAt(THU, "20:00") });
    expect(r).toMatchObject({ state: "until", label: "เปิดถึง 01:00" });
  });

  it("ตอน 00:30 ของวันถัดไป ยังอยู่ในช่วงเปิดของเมื่อวาน เปิดถึง 01:00", () => {
    const r = openUntil({ shopHours: court, timeOff: [], now: instantAt(FRI, "00:30") });
    expect(r.label).toBe("เปิดถึง 01:00");
    expect(r.state).toBe("until");
  });

  it("ตอน 10:00 ก่อนร้านเปิด ยังบอกเวลาปิดของวันนี้ (01:00)", () => {
    expect(openUntil({ shopHours: court, timeOff: [], now: instantAt(THU, "10:00") }).label).toBe(
      "เปิดถึง 01:00",
    );
  });

  it("ตอน 01:00 พอดีถือว่าปิดแล้ว (ช่วงเวลาเป็น [start, end)) แต่รอบของวันนี้ยังมา", () => {
    const r = openUntil({ shopHours: court, timeOff: [], now: instantAt(FRI, "01:00") });
    expect(r.label).toBe("เปิดถึง 01:00");
  });

  it("เวลาปิดมาจากข้อมูล ไม่ได้ฝังตายตัว: ร้านปิด 22:30 ได้ “เปิดถึง 22:30”", () => {
    const r = openUntil({
      shopHours: everyDay("09:00", "22:30"),
      timeOff: [],
      now: instantAt(THU, "12:00"),
    });
    expect(r.label).toBe("เปิดถึง 22:30");
  });

  it("ปิดตอนเที่ยงคืนพอดีแสดง 00:00", () => {
    const r = openUntil({
      shopHours: everyDay("10:00", "00:00"),
      timeOff: [],
      now: instantAt(THU, "12:00"),
    });
    expect(r.label).toBe("เปิดถึง 00:00");
  });

  it("มีช่วงพักกลางวัน ยังแสดงเวลาปิดท้ายวัน ไม่ใช่เวลาเริ่มพัก", () => {
    const r = openUntil({
      shopHours: everyDay("10:00", "20:00", { breakStart: "12:00", breakEnd: "13:00" }),
      timeOff: [],
      now: instantAt(THU, "11:00"),
    });
    expect(r.label).toBe("เปิดถึง 20:00");
  });

  it("เลยเวลาปิดของวันนี้แล้ว (ร้านปกติ) แสดงว่าวันนี้ปิดทำการแล้ว", () => {
    const r = openUntil({
      shopHours: everyDay("10:00", "20:00"),
      timeOff: [],
      now: instantAt(THU, "21:00"),
    });
    expect(r).toMatchObject({ state: "ended", label: "วันนี้ปิดทำการแล้ว" });
  });

  it("วันที่ร้านไม่มีเวลาทำการ (เช่น ปิดวันจันทร์) แสดงว่าวันนี้ร้านปิดทำการ", () => {
    const MON = "2026-12-14";
    const r = openUntil({
      shopHours: [1, 2, 3, 4, 5, 6, 0]
        .filter((d) => d !== 1)
        .map((weekday) => ({
          weekday,
          opensAt: "10:00",
          closesAt: "20:00",
        })),
      timeOff: [],
      now: instantAt(MON, "12:00"),
    });
    expect(r).toMatchObject({ state: "closed", label: "วันนี้ร้านปิดทำการ" });
  });

  it("วันหยุดทั้งวันของร้าน (TimeOff) ทำให้วันนี้ร้านปิดทำการ", () => {
    const r = openUntil({
      shopHours: everyDay("10:00", "20:00"),
      timeOff: [{ startsAt: instantAt(THU, "00:00"), endsAt: instantAt(FRI, "00:00") }],
      now: instantAt(THU, "12:00"),
    });
    expect(r.state).toBe("closed");
  });

  it("วันหยุดครึ่งวันตอนบ่าย ร้านปิดเร็วขึ้น: เปิดถึง 14:00", () => {
    const r = openUntil({
      shopHours: everyDay("10:00", "20:00"),
      timeOff: [{ startsAt: instantAt(THU, "14:00"), endsAt: instantAt(FRI, "00:00") }],
      now: instantAt(THU, "11:00"),
    });
    expect(r.label).toBe("เปิดถึง 14:00");
  });

  it("now เป็น UTC ของวันก่อนหน้า (23:30Z = 06:30 วันถัดไปในไทย) ใช้เวลาทำการของวันไทย", () => {
    // 23:30Z ของ พฤ. 17 = 06:30 ศ. 18 ในไทย ร้านเปิด ศ. 10:00–20:00 เท่านั้น
    const shopHours = [{ weekday: 5, opensAt: "10:00", closesAt: "20:00" }];
    const r = openUntil({ shopHours, timeOff: [], now: new Date("2026-12-17T23:30:00Z") });
    expect(r.label).toBe("เปิดถึง 20:00");
  });

  it("ข้ามปี: 00:30 วันที่ 1 ม.ค. ยังอยู่ในช่วงเปิดของ 31 ธ.ค.", () => {
    const r = openUntil({
      shopHours: everyDay("16:00", "01:00"),
      timeOff: [],
      now: instantAt("2027-01-01", "00:30"),
    });
    expect(r.label).toBe("เปิดถึง 01:00");
  });

  it("คืนเวลาปิดเป็น instant ให้ใช้ต่อได้", () => {
    const r = openUntil({
      shopHours: everyDay("16:00", "01:00"),
      timeOff: [],
      now: instantAt(THU, "20:00"),
    });
    expect(r.state === "until" && r.closesAt.toISOString()).toBe("2026-12-17T18:00:00.000Z");
  });
});
