import { describe, expect, it } from "vitest";
import {
  ACTIVE_STATUSES,
  BOOKING_STATUSES,
  isActive,
  isTerminal,
  transition,
  type BookingAction,
  type BookingStatus,
} from "./status";

const startsAt = new Date("2026-12-10T05:00:00Z"); // 12:00 เวลาไทย
const before = new Date("2026-12-10T04:59:00Z");
const after = new Date("2026-12-10T05:01:00Z");

describe("เครื่องสถานะของนัด", () => {
  it("PENDING ยืนยันแล้วเป็น CONFIRMED (ทำก่อนเวลาเริ่มได้)", () => {
    expect(transition("PENDING", "confirm", { startsAt, now: before })).toEqual({
      ok: true,
      to: "CONFIRMED",
    });
  });

  it("PENDING ยกเลิกแล้วเป็น CANCELLED", () => {
    expect(transition("PENDING", "cancel", { startsAt, now: before })).toEqual({
      ok: true,
      to: "CANCELLED",
    });
  });

  it("CONFIRMED ยกเลิกแล้วเป็น CANCELLED", () => {
    expect(transition("CONFIRMED", "cancel", { startsAt, now: before })).toEqual({
      ok: true,
      to: "CANCELLED",
    });
  });

  it("CONFIRMED กด complete หลังเวลาเริ่มนัดแล้วเป็น COMPLETED", () => {
    expect(transition("CONFIRMED", "complete", { startsAt, now: after })).toEqual({
      ok: true,
      to: "COMPLETED",
    });
  });

  it("CONFIRMED กด no_show หลังเวลาเริ่มนัดแล้วเป็น NO_SHOW", () => {
    expect(transition("CONFIRMED", "no_show", { startsAt, now: after })).toEqual({
      ok: true,
      to: "NO_SHOW",
    });
  });

  it("กด complete หรือ no_show ตรงเวลาเริ่มพอดีได้", () => {
    expect(transition("CONFIRMED", "complete", { startsAt, now: startsAt }).ok).toBe(true);
    expect(transition("CONFIRMED", "no_show", { startsAt, now: startsAt }).ok).toBe(true);
  });

  it.each(["complete", "no_show"] as const)("กด %s ก่อนเวลาเริ่มนัดไม่ได้", (action) => {
    expect(transition("CONFIRMED", action, { startsAt, now: before })).toEqual({
      ok: false,
      reason: "NOT_STARTED_YET",
    });
  });

  it.each(["complete", "no_show", "confirm"] as const)(
    "PENDING ใช้ %s ไม่ได้ ยกเว้น confirm",
    (action) => {
      const result = transition("PENDING", action, { startsAt, now: after });
      expect(result.ok).toBe(action === "confirm");
    },
  );

  it("CONFIRMED ยืนยันซ้ำไม่ได้", () => {
    expect(transition("CONFIRMED", "confirm", { startsAt, now: before })).toEqual({
      ok: false,
      reason: "INVALID_TRANSITION",
    });
  });

  const terminals: BookingStatus[] = ["COMPLETED", "CANCELLED", "NO_SHOW"];
  const actions: BookingAction[] = ["confirm", "complete", "no_show", "cancel"];
  it.each(terminals.flatMap((s) => actions.map((a) => [s, a] as const)))(
    "สถานะสุดท้าย %s เปลี่ยนต่อด้วย %s ไม่ได้",
    (status, action) => {
      expect(transition(status, action, { startsAt, now: after })).toEqual({
        ok: false,
        reason: "INVALID_TRANSITION",
      });
    },
  );

  it("บอกได้ว่าสถานะไหนเป็นสถานะสุดท้าย", () => {
    expect(BOOKING_STATUSES.filter(isTerminal)).toEqual(terminals);
  });

  it("นัดที่ยังมีผล (บังช่วงเวลา) คือ PENDING และ CONFIRMED เท่านั้น", () => {
    expect(ACTIVE_STATUSES).toEqual(["PENDING", "CONFIRMED"]);
    expect(BOOKING_STATUSES.filter(isActive)).toEqual(["PENDING", "CONFIRMED"]);
  });
});
