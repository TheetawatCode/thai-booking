/** สิทธิ์ของหลังบ้าน (Spec §11): OWNER ทำได้ทั้งหมด ส่วน STAFF แก้การตั้งค่าร้านไม่ได้ */
export const STAFF_ROLES = ["OWNER", "STAFF"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const PERMISSIONS = [
  "booking.view",
  "booking.transition",
  "booking.reschedule",
  "booking.create",
  "inbox.view",
  "jobs.view",
  "settings.manage",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const OWNER_ONLY: ReadonlySet<Permission> = new Set(["settings.manage"]);

export function isStaffRole(value: unknown): value is StaffRole {
  return value === "OWNER" || value === "STAFF";
}

/** บทบาทที่ไม่รู้จัก (หรือไม่มี) ทำอะไรไม่ได้เลย */
export function can(role: string | null | undefined, permission: Permission): boolean {
  if (!isStaffRole(role)) return false;
  return role === "OWNER" || !OWNER_ONLY.has(permission);
}
