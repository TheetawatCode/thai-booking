/**
 * ชั้นเชื่อม Next.js ↔ หลังบ้าน: อ่านเซสชัน Auth.js + คุกกี้ร้านที่เลือก แล้วแปลงเป็น StaffContext
 * ทุกหน้าและทุก server action ของ /admin ต้องเรียก `requireStaff()` ก่อนทำอะไร
 * คุกกี้ร้านเป็นแค่ "ร้านที่ขอ" ผ่านการตรวจกับ Membership เสมอ
 */
import { connection } from "next/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { systemClock } from "@/server/clock";
import { getPrisma } from "@/server/db";

import {
  listMemberships,
  resolveStaffContext,
  type MembershipInfo,
  type StaffContext,
} from "./access";

export const ACTIVE_TENANT_COOKIE = "tb-admin-tenant";

export interface StaffSession {
  ctx: StaffContext;
  user: { name: string; email: string };
  memberships: MembershipInfo[];
  /** ร้านที่กำลังใช้งาน (อยู่ใน memberships เสมอ) */
  active: MembershipInfo;
  deps: { prisma: ReturnType<typeof getPrisma>; clock: typeof systemClock };
}

/** คืน null ถ้ายังไม่ได้เข้าสู่ระบบหรือไม่มี Membership (server action ใช้ตอบ error แทนการ redirect) */
export async function getStaffSession(): Promise<StaffSession | null> {
  // Auth.js สุ่มค่าด้วย crypto ซึ่ง Cache Components ไม่ยอมให้ทำตอน prerender: รอจนมีคำขอจริงก่อน
  await connection();
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return null;
  const prisma = getPrisma();
  const requested = (await cookies()).get(ACTIVE_TENANT_COOKIE)?.value;
  const ctx = await resolveStaffContext(prisma, userId, requested);
  if (!ctx) return null;
  const memberships = await listMemberships(prisma, userId);
  const active = memberships.find((m) => m.tenantId === ctx.tenantId);
  if (!active) return null;
  return {
    ctx,
    user: { name: session.user?.name ?? "", email: session.user?.email ?? "" },
    memberships,
    active,
    deps: { prisma, clock: systemClock },
  };
}

export async function requireStaff(): Promise<StaffSession> {
  const staff = await getStaffSession();
  if (!staff) redirect("/admin/login");
  return staff;
}
