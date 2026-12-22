import { describe, expect, it } from "vitest";

import { PERMISSIONS, can, isStaffRole, type Permission } from "./permissions";

const BOOKING_PERMISSIONS: Permission[] = [
  "booking.view",
  "booking.transition",
  "booking.reschedule",
  "booking.create",
  "inbox.view",
  "jobs.view",
];

describe("สิทธิ์ของหลังบ้าน", () => {
  it("OWNER ทำได้ทุกสิทธิ์ รวมถึงแก้การตั้งค่าร้าน", () => {
    for (const p of PERMISSIONS) expect(can("OWNER", p), p).toBe(true);
  });

  it("STAFF ดูนัด เปลี่ยนสถานะ เลื่อน สร้างนัด และดูกล่องข้อความ/งานล้มเหลวได้", () => {
    for (const p of BOOKING_PERMISSIONS) expect(can("STAFF", p), p).toBe(true);
  });

  it("STAFF แก้การตั้งค่าร้านไม่ได้", () => {
    expect(can("STAFF", "settings.manage")).toBe(false);
  });

  it("บทบาทที่ไม่รู้จักหรือไม่มีบทบาททำอะไรไม่ได้เลย", () => {
    for (const p of PERMISSIONS) {
      expect(can("GUEST", p)).toBe(false);
      expect(can(undefined, p)).toBe(false);
    }
  });

  it("isStaffRole รับเฉพาะ OWNER และ STAFF", () => {
    expect(isStaffRole("OWNER")).toBe(true);
    expect(isStaffRole("STAFF")).toBe(true);
    expect(isStaffRole("owner")).toBe(false);
    expect(isStaffRole(null)).toBe(false);
  });
});
