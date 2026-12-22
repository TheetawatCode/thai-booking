import { describe, expect, it } from "vitest";

import { actorLabel, describeEvent, formatPhoneTh, templateLabel } from "./format";

describe("เบอร์โทร", () => {
  it("เบอร์มือถือ 10 หลักจัดเป็น 3-3-4", () => {
    expect(formatPhoneTh("0815550001")).toBe("081-555-0001");
  });

  it("เบอร์บ้าน 9 หลักจัดเป็น 2-3-4", () => {
    expect(formatPhoneTh("025551234")).toBe("02-555-1234");
  });

  it("รูปแบบอื่นแสดงตามเดิมโดยไม่ทำให้พัง", () => {
    expect(formatPhoneTh("12345")).toBe("12345");
    expect(formatPhoneTh("")).toBe("");
  });
});

describe("ประวัตินัด (BookingEvent)", () => {
  const at = new Date("2027-01-10T03:00:00Z");

  it("สร้างนัด: ผู้จองเองหรือ staff สร้างแทน", () => {
    const byCustomer = describeEvent({
      type: "CREATED",
      actor: "CUSTOMER",
      at,
      toStatus: "CONFIRMED",
    });
    expect(byCustomer.title).toBe("สร้างนัด (ยืนยันแล้ว)");
    expect(byCustomer.actor).toBe("ลูกค้า");
    const byStaff = describeEvent({ type: "CREATED", actor: "STAFF", at, toStatus: "PENDING" });
    expect(byStaff.title).toBe("สร้างนัด (รอยืนยัน)");
    expect(byStaff.actor).toBe("พนักงาน");
  });

  it("เปลี่ยนสถานะแสดงจาก → เป็น พร้อมเหตุผลที่ยกเลิกถ้ามี", () => {
    const e = describeEvent({
      type: "STATUS_CHANGED",
      actor: "STAFF",
      at,
      fromStatus: "CONFIRMED",
      toStatus: "CANCELLED",
      meta: { reason: "ลูกค้าโทรแจ้ง" },
    });
    expect(e.title).toBe("เปลี่ยนสถานะ: ยืนยันแล้ว → ยกเลิก");
    expect(e.detail).toBe("เหตุผล: ลูกค้าโทรแจ้ง");
  });

  it("เลื่อนนัดแสดงเวลาเดิมและเวลาใหม่ในเขตเวลาไทย", () => {
    const e = describeEvent({
      type: "RESCHEDULED",
      actor: "STAFF",
      at,
      meta: { fromStartsAt: "2027-01-11T06:00:00.000Z", toStartsAt: "2027-01-12T08:30:00.000Z" },
    });
    expect(e.title).toBe("เลื่อนนัด");
    expect(e.detail).toBe("จาก จ. 11 ม.ค. 2570 13:00 เป็น อ. 12 ม.ค. 2570 15:30");
  });

  it("meta ที่ไม่ครบหรือรูปแบบแปลกไม่ทำให้พัง", () => {
    expect(describeEvent({ type: "RESCHEDULED", actor: "CUSTOMER", at, meta: null }).detail).toBe(
      undefined,
    );
    expect(
      describeEvent({
        type: "STATUS_CHANGED",
        actor: "SYSTEM",
        at,
        fromStatus: null,
        toStatus: "NO_SHOW",
        meta: "ไม่ใช่ออบเจ็กต์",
      }).title,
    ).toBe("เปลี่ยนสถานะ: → ไม่มาตามนัด");
    expect(
      describeEvent({
        type: "RESCHEDULED",
        actor: "CUSTOMER",
        at,
        meta: { fromStartsAt: "ไม่ใช่วันที่", toStartsAt: 5 },
      }).detail,
    ).toBe(undefined);
  });

  it("ป้ายผู้ทำรายการและชื่อเทมเพลตเป็นภาษาไทย", () => {
    expect(actorLabel("SYSTEM")).toBe("ระบบ");
    expect(templateLabel("CONFIRMED")).toBe("ยืนยันนัดแล้ว");
    expect(templateLabel("REMINDER_24H")).toBe("เตือนก่อนนัด 24 ชม.");
    expect(templateLabel("ไม่รู้จัก")).toBe("ไม่รู้จัก");
  });
});
