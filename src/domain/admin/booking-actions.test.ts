import { describe, expect, it } from "vitest";

import { instantAt } from "../time";
import { actionLabel, availableActions, canStaffReschedule } from "./booking-actions";

const START = instantAt("2027-01-11", "13:00");
const before = instantAt("2027-01-11", "12:00");
const after = instantAt("2027-01-11", "13:00");

const enabled = (list: ReturnType<typeof availableActions>) =>
  list.filter((a) => a.enabled).map((a) => a.action);

describe("ปุ่มเปลี่ยนสถานะที่หลังบ้านแสดง", () => {
  it("นัดรอยืนยัน: ยืนยันและยกเลิกได้ ส่วนเสร็จสิ้น/ไม่มาไม่แสดง", () => {
    const list = availableActions("PENDING", START, before);
    expect(list.map((a) => a.action)).toEqual(["confirm", "cancel"]);
    expect(enabled(list)).toEqual(["confirm", "cancel"]);
  });

  it("นัดที่ยืนยันแล้วก่อนเวลาเริ่ม: เสร็จสิ้นและไม่มาตามนัดกดไม่ได้พร้อมเหตุผล", () => {
    const list = availableActions("CONFIRMED", START, before);
    expect(list.map((a) => a.action)).toEqual(["complete", "no_show", "cancel"]);
    expect(enabled(list)).toEqual(["cancel"]);
    const complete = list.find((a) => a.action === "complete");
    expect(complete?.enabled).toBe(false);
    expect(complete?.reason).toBe("ทำได้หลังถึงเวลาเริ่มนัดเท่านั้น");
  });

  it("นัดที่ยืนยันแล้วเมื่อถึงเวลาเริ่มพอดี: กดเสร็จสิ้นและไม่มาตามนัดได้", () => {
    expect(enabled(availableActions("CONFIRMED", START, after))).toEqual([
      "complete",
      "no_show",
      "cancel",
    ]);
  });

  it("สถานะสุดท้ายไม่มีปุ่มเปลี่ยนสถานะ", () => {
    for (const s of ["COMPLETED", "CANCELLED", "NO_SHOW"] as const) {
      expect(availableActions(s, START, after)).toEqual([]);
    }
  });

  it("ทุกปุ่มมีคำกำกับภาษาไทย", () => {
    expect(actionLabel("confirm")).toBe("ยืนยันนัด");
    expect(actionLabel("complete")).toBe("เสร็จสิ้น");
    expect(actionLabel("no_show")).toBe("ไม่มาตามนัด");
    expect(actionLabel("cancel")).toBe("ยกเลิกนัด");
  });

  it("เลื่อนนัดได้เฉพาะนัดที่ยังบังช่วงเวลา (รอยืนยัน/ยืนยันแล้ว)", () => {
    expect(canStaffReschedule("PENDING")).toBe(true);
    expect(canStaffReschedule("CONFIRMED")).toBe(true);
    expect(canStaffReschedule("COMPLETED")).toBe(false);
    expect(canStaffReschedule("CANCELLED")).toBe(false);
    expect(canStaffReschedule("NO_SHOW")).toBe(false);
  });
});
