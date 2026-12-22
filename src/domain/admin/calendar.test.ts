import { describe, expect, it } from "vitest";

import { instantAt } from "../time";
import {
  agendaOrder,
  businessDate,
  dayGridRange,
  groupByResource,
  parseCalendarDate,
  parseCalendarView,
  shiftDate,
  weekOf,
  blockPosition,
  type CalendarBooking,
} from "./calendar";

const b = (
  id: string,
  resourceId: string,
  date: string,
  from: string,
  to: string,
): CalendarBooking => ({
  id,
  resourceId,
  startsAt: instantAt(date, from),
  endsAt: instantAt(date, to),
});

describe("พารามิเตอร์ของปฏิทิน", () => {
  it("วันที่ที่ถูกต้องใช้ตามนั้น ส่วนค่าที่ผิดรูปแบบหรือเป็นวันที่ไม่มีจริงใช้วันนี้", () => {
    expect(parseCalendarDate("2027-01-11", "2027-01-05")).toBe("2027-01-11");
    expect(parseCalendarDate("2027-02-30", "2027-01-05")).toBe("2027-01-05");
    expect(parseCalendarDate("พรุ่งนี้", "2027-01-05")).toBe("2027-01-05");
    expect(parseCalendarDate(undefined, "2027-01-05")).toBe("2027-01-05");
  });

  it("มุมมองที่รู้จักมีแค่ day กับ week ที่เหลือใช้ day", () => {
    expect(parseCalendarView("week")).toBe("week");
    expect(parseCalendarView("day")).toBe("day");
    expect(parseCalendarView("month")).toBe("day");
    expect(parseCalendarView(undefined)).toBe("day");
  });

  it("เลื่อนวันข้ามสิ้นปีได้ถูกต้อง", () => {
    expect(shiftDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDate("2027-01-01", -1)).toBe("2026-12-31");
  });
});

describe("สัปดาห์", () => {
  it("สัปดาห์เริ่มวันจันทร์และจบวันอาทิตย์ (วันอาทิตย์อยู่ท้ายสัปดาห์)", () => {
    const w = weekOf("2027-01-10"); // อาทิตย์
    expect(w.days[0]).toBe("2027-01-04");
    expect(w.days[6]).toBe("2027-01-10");
    expect(w.days).toHaveLength(7);
  });

  it("วันจันทร์เป็นวันแรกของสัปดาห์ตัวเอง และข้ามปีได้", () => {
    expect(weekOf("2027-01-11").days[0]).toBe("2027-01-11");
    expect(weekOf("2027-01-01").days[0]).toBe("2026-12-28");
  });
});

describe("จัดนัดตาม resource", () => {
  it("แบ่งคอลัมน์ตาม resource ตามลำดับที่ให้มา และเรียงนัดตามเวลาเริ่ม", () => {
    const rows = [
      b("b3", "r2", "2027-01-11", "15:00", "16:00"),
      b("b1", "r1", "2027-01-11", "13:00", "14:00"),
      b("b2", "r1", "2027-01-11", "10:00", "11:00"),
    ];
    const cols = groupByResource(rows, ["r1", "r2", "r3"]);
    expect(cols.map((c) => c.resourceId)).toEqual(["r1", "r2", "r3"]);
    expect(cols[0]?.bookings.map((x) => x.id)).toEqual(["b2", "b1"]);
    expect(cols[1]?.bookings.map((x) => x.id)).toEqual(["b3"]);
    expect(cols[2]?.bookings).toEqual([]);
  });

  it("นัดของ resource ที่ไม่อยู่ในรายการ (เช่น ปิดใช้งานแล้ว) ไม่หายไป แต่ไปอยู่ท้ายสุด", () => {
    const cols = groupByResource([b("x", "gone", "2027-01-11", "10:00", "11:00")], ["r1"]);
    expect(cols.map((c) => c.resourceId)).toEqual(["r1", "gone"]);
    expect(cols[1]?.bookings).toHaveLength(1);
  });

  it("รายการบนมือถือเรียงตามเวลาเริ่ม ถ้าเริ่มพร้อมกันเรียงตาม id เพื่อให้ผลเดิมทุกครั้ง", () => {
    const rows = [
      b("b2", "r2", "2027-01-11", "10:00", "11:00"),
      b("b1", "r1", "2027-01-11", "10:00", "11:00"),
      b("b0", "r1", "2027-01-11", "09:00", "10:00"),
    ];
    expect(agendaOrder(rows).map((x) => x.id)).toEqual(["b0", "b1", "b2"]);
  });
});

describe("ตารางเวลารายวัน", () => {
  it("ใช้เวลาเปิด–ปิดของร้านเป็นช่วงของตาราง", () => {
    const r = dayGridRange("2027-01-11", { opensAt: "10:00", closesAt: "20:00" }, []);
    expect(r).toEqual({ startMin: 600, endMin: 1200 });
  });

  it("ร้านปิดวันนั้นและไม่มีนัด ใช้ช่วงมาตรฐาน 09:00–18:00", () => {
    expect(dayGridRange("2027-01-11", null, [])).toEqual({ startMin: 540, endMin: 1080 });
  });

  it("นัดที่เลยเวลาปิด (buffer หรือเลยเที่ยงคืน) ขยายช่วงตารางให้เห็นครบ", () => {
    const rows = [b("a", "r1", "2027-01-11", "19:00", "20:30")];
    expect(dayGridRange("2027-01-11", { opensAt: "10:00", closesAt: "20:00" }, rows)).toEqual({
      startMin: 600,
      endMin: 1260,
    });
  });

  it("ร้านที่ปิดหลังเที่ยงคืน (16:00–01:00) ช่วงตารางไปถึง 25:00", () => {
    expect(dayGridRange("2027-01-11", { opensAt: "16:00", closesAt: "01:00" }, [])).toEqual({
      startMin: 960,
      endMin: 1500,
    });
  });

  it("ตำแหน่งบล็อกนัดเป็นเปอร์เซ็นต์ของช่วงตาราง และไม่ติดลบหรือเกิน 100", () => {
    const range = { startMin: 600, endMin: 1200 };
    const p = blockPosition(b("a", "r1", "2027-01-11", "12:00", "13:00"), "2027-01-11", range);
    expect(p).toEqual({ topPct: 20, heightPct: 10 });
    const early = blockPosition(b("a", "r1", "2027-01-11", "08:00", "11:00"), "2027-01-11", range);
    expect(early.topPct).toBe(0);
    expect(early.heightPct).toBeCloseTo(10);
  });

  it("นัดที่เริ่มหลังเที่ยงคืนของวันที่เปิด นับต่อจากเวลาของวันนั้น (เช่น 00:30 = 24:30)", () => {
    const range = { startMin: 960, endMin: 1500 };
    const late: CalendarBooking = {
      id: "l",
      resourceId: "r1",
      startsAt: instantAt("2027-01-12", "00:00"),
      endsAt: instantAt("2027-01-12", "01:00"),
    };
    const p = blockPosition(late, "2027-01-11", range);
    expect(p.topPct).toBeCloseTo(((1440 - 960) / 540) * 100);
    expect(p.heightPct).toBeCloseTo((60 / 540) * 100);
  });
});

describe("วันที่เปิดของนัด (ร้านที่ปิดหลังเที่ยงคืน)", () => {
  const night = (weekday: number) =>
    weekday === 1 || weekday === 2 ? { opensAt: "16:00", closesAt: "01:00" } : null;

  it("นัดช่วงดึกหลังเที่ยงคืนนับเป็นของวันที่เปิดก่อนหน้า", () => {
    // จันทร์ 11 ม.ค. 2570 เปิด 16:00–01:00 → 00:30 ของอังคารที่ 12 เป็นของวันจันทร์
    expect(businessDate(instantAt("2027-01-12", "00:30"), night)).toBe("2027-01-11");
  });

  it("นัดที่เริ่มพอดีเวลาปิดข้ามคืน (01:00) ไม่ใช่ของวันก่อนหน้าแล้ว", () => {
    expect(businessDate(instantAt("2027-01-12", "01:00"), night)).toBe("2027-01-12");
  });

  it("นัดช่วงเย็นเป็นของวันนั้นตามปกติ", () => {
    expect(businessDate(instantAt("2027-01-12", "18:00"), night)).toBe("2027-01-12");
  });

  it("วันก่อนหน้าไม่เปิด หรือปิดไม่เกินเที่ยงคืน นับเป็นของวันปฏิทินตามจริง", () => {
    expect(businessDate(instantAt("2027-01-14", "00:30"), night)).toBe("2027-01-14");
    const normal = () => ({ opensAt: "10:00", closesAt: "20:00" });
    expect(businessDate(instantAt("2027-01-12", "00:30"), normal)).toBe("2027-01-12");
  });
});
