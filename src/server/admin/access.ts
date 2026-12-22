/**
 * สิทธิ์ของหลังบ้าน (Spec §11, CLAUDE.md กฎข้อ 3)
 * `StaffContext` สร้างได้จาก `resolveStaffContext` เท่านั้น ซึ่งอ่าน Membership จากฐานข้อมูลทุกครั้ง
 * tenantId ที่ client ขอมาเป็นแค่ "คำขอสลับร้าน" ที่ต้องตรงกับ Membership ของผู้ใช้ ไม่งั้นถูกเมิน
 */
import { can, isStaffRole, type Permission, type StaffRole } from "@/domain/admin";
import type { PrismaClient } from "@/generated/prisma/client";
import { verifyPassword } from "@/server/auth/password";

export interface StaffContext {
  staffUserId: string;
  tenantId: string;
  role: StaffRole;
}

export type Forbidden = { ok: false; code: "FORBIDDEN" };
export const FORBIDDEN: Forbidden = { ok: false, code: "FORBIDDEN" };

/** ทุก service ของหลังบ้านเรียกก่อนทำงาน: บทบาทไม่มีสิทธิ์นี้ → FORBIDDEN */
export function authorize(ctx: StaffContext, permission: Permission): Forbidden | null {
  return can(ctx.role, permission) ? null : FORBIDDEN;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface StaffIdentity {
  id: string;
  email: string;
  name: string;
}

/** ตรวจอีเมล/รหัสผ่าน ได้ผู้ใช้ก็ต่อเมื่อรหัสถูกและมีอย่างน้อยหนึ่ง Membership (ไม่บอกว่าผิดที่ข้อไหน) */
export async function authenticateStaff(
  prisma: PrismaClient,
  email: string,
  password: string,
): Promise<StaffIdentity | null> {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !password) return null;
  const user = await prisma.staffUser.findUnique({
    where: { email: normalized },
    include: { _count: { select: { memberships: true } } },
  });
  if (!user) return null;
  if (!(await verifyPassword(password, user.passwordHash))) return null;
  if (user._count.memberships === 0) return null;
  return { id: user.id, email: user.email, name: user.name };
}

export interface MembershipInfo {
  tenantId: string;
  slug: string;
  name: string;
  themeKey: string;
  role: StaffRole;
}

export async function listMemberships(
  prisma: PrismaClient,
  staffUserId: string,
): Promise<MembershipInfo[]> {
  if (!UUID.test(staffUserId)) return [];
  const rows = await prisma.membership.findMany({
    where: { staffUserId },
    include: { tenant: { select: { slug: true, name: true, themeKey: true } } },
  });
  return rows
    .filter((m) => isStaffRole(m.role))
    .map((m) => ({
      tenantId: m.tenantId,
      slug: m.tenant.slug,
      name: m.tenant.name,
      themeKey: m.tenant.themeKey,
      role: m.role,
    }))
    .toSorted((a, b) => a.name.localeCompare(b.name, "th") || a.slug.localeCompare(b.slug));
}

/**
 * ร้านที่กำลังใช้งานของผู้ใช้: ใช้ `requestedTenantId` เมื่อผู้ใช้เป็นสมาชิกของร้านนั้นจริง
 * ไม่งั้นตกกลับไปร้านแรกของตัวเอง ไม่มี Membership เลย = null (เซสชันใช้ต่อไม่ได้)
 */
export async function resolveStaffContext(
  prisma: PrismaClient,
  staffUserId: string,
  requestedTenantId?: string | null,
): Promise<StaffContext | null> {
  const memberships = await listMemberships(prisma, staffUserId);
  const chosen =
    memberships.find((m) => m.tenantId === requestedTenantId) ?? memberships[0] ?? null;
  return chosen ? { staffUserId, tenantId: chosen.tenantId, role: chosen.role } : null;
}
