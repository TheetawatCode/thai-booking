import { describe, expect, it } from "vitest";

import { formatCutoff, policyReasonMessage } from "./policy-messages";

describe("formatCutoff: ระยะ cutoff เป็นภาษาไทย", () => {
  it.each([
    [30, "30 นาที"],
    [60, "1 ชั่วโมง"],
    [180, "3 ชั่วโมง"],
    [90, "1 ชั่วโมง 30 นาที"],
    [1440, "1 วัน"],
    [2880, "2 วัน"],
    [1500, "25 ชั่วโมง"],
  ])("%i นาที = %s", (min, text) => {
    expect(formatCutoff(min)).toBe(text);
  });
});

const policy = { cancelCutoffMin: 180, rescheduleCutoffMin: 120, maxReschedules: 2 };

describe("policyReasonMessage: เหตุผลที่ยกเลิก/เลื่อนไม่ได้", () => {
  it("เลย cutoff ของการยกเลิก บอกเวลา cutoff และให้โทรหาร้าน", () => {
    const m = policyReasonMessage("cancel", "CUTOFF_PASSED", { policy, status: "CONFIRMED" });
    expect(m).toContain("3 ชั่วโมง");
    expect(m).toContain("ยกเลิก");
    expect(m).toContain("ติดต่อร้าน");
  });

  it("เลย cutoff ของการเลื่อน ใช้ค่าของการเลื่อน ไม่ใช่ของการยกเลิก", () => {
    const m = policyReasonMessage("reschedule", "CUTOFF_PASSED", { policy, status: "CONFIRMED" });
    expect(m).toContain("2 ชั่วโมง");
    expect(m).toContain("เลื่อน");
  });

  it("เลื่อนครบจำนวนครั้งแล้ว บอกจำนวนที่ร้านอนุญาต", () => {
    const m = policyReasonMessage("reschedule", "LIMIT_REACHED", { policy, status: "CONFIRMED" });
    expect(m).toContain("2 ครั้ง");
    expect(m).toContain("ติดต่อร้าน");
  });

  it.each([
    ["CANCELLED", "ยกเลิกไปแล้ว"],
    ["COMPLETED", "เสร็จสิ้นแล้ว"],
    ["NO_SHOW", "ไม่มาตามนัด"],
  ] as const)("นัดสถานะ %s ทำรายการไม่ได้ และบอกสถานะ", (status, text) => {
    expect(policyReasonMessage("cancel", "INVALID_STATUS", { policy, status })).toContain(text);
    expect(policyReasonMessage("reschedule", "INVALID_STATUS", { policy, status })).toContain(text);
  });

  it("สถานะที่ยังมีผลแต่ INVALID_STATUS (ไม่น่าเกิด) ยังได้ข้อความทั่วไป", () => {
    expect(
      policyReasonMessage("cancel", "INVALID_STATUS", { policy, status: "CONFIRMED" }),
    ).toContain("ไม่สามารถ");
  });
});
