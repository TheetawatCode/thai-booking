import { describe, expect, it } from "vitest";

import { BOOKING_STATUSES } from "./status";
import { statusDisplay } from "./status-display";

describe("statusDisplay", () => {
  it("ใช้คำกำกับตามรายการคงที่ของ design system", () => {
    expect(statusDisplay("PENDING").label).toBe("รอยืนยัน");
    expect(statusDisplay("CONFIRMED").label).toBe("ยืนยันแล้ว");
    expect(statusDisplay("COMPLETED").label).toBe("เสร็จสิ้น");
    expect(statusDisplay("CANCELLED").label).toBe("ยกเลิก");
    expect(statusDisplay("NO_SHOW").label).toBe("ไม่มาตามนัด");
  });

  it("โทนสี: รอยืนยัน = warning, ยืนยันแล้ว/เสร็จสิ้น = success, ยกเลิก/ไม่มาตามนัด = danger", () => {
    expect(statusDisplay("PENDING").tone).toBe("warning");
    expect(statusDisplay("CONFIRMED").tone).toBe("success");
    expect(statusDisplay("COMPLETED").tone).toBe("success");
    expect(statusDisplay("CANCELLED").tone).toBe("danger");
    expect(statusDisplay("NO_SHOW").tone).toBe("danger");
  });

  it("ทุกสถานะมีทั้งไอคอนและคำกำกับ และไม่ซ้ำกัน เพื่อไม่ต้องพึ่งสีอย่างเดียว", () => {
    const all = BOOKING_STATUSES.map((s) => statusDisplay(s));
    for (const d of all) {
      expect(d.label.length).toBeGreaterThan(0);
      expect(d.icon.length).toBeGreaterThan(0);
    }
    expect(new Set(all.map((d) => d.label)).size).toBe(all.length);
    expect(new Set(all.map((d) => d.icon)).size).toBe(all.length);
  });
});
