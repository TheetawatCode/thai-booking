"use server";

import { AuthError } from "next-auth";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import { auth, signIn, signOut } from "@/auth";
import {
  getStaffRescheduleAvailability,
  getWalkInAvailability,
  resolveStaffContext,
  staffCreateBooking,
  staffReschedule,
  staffTransition,
  type StaffCreateInput,
} from "@/server/admin";
import { toDayDTOs, type DayDTO } from "@/server/admin/dto";
import { adminFailureMessage } from "@/server/admin/messages";
import { ACTIVE_TENANT_COOKIE, getStaffSession } from "@/server/admin/session";
import { getPrisma } from "@/server/db";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/server/seed/data";

/**
 * ทุก action ตรวจเซสชันและสร้าง StaffContext จาก Membership ใหม่ทุกครั้ง
 * ไม่รับ tenantId/role จาก client (รับแค่ id ของนัดที่ต้องเป็นของร้านใน Membership)
 */

export interface FormState {
  ok: boolean;
  message?: string;
}

const LOGIN_FAILED = "อีเมลหรือรหัสผ่านไม่ถูกต้อง ตรวจสอบแล้วลองอีกครั้ง";

async function signInWith(email: string, password: string): Promise<FormState> {
  try {
    await signIn("credentials", { email, password, redirectTo: "/admin" });
    return { ok: true };
  } catch (error) {
    if (error instanceof AuthError) return { ok: false, message: LOGIN_FAILED };
    throw error; // redirect หลังเข้าสู่ระบบสำเร็จก็โยนมาทางนี้ ต้องปล่อยผ่าน
  }
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  if (!email.trim() || !password) {
    return { ok: false, message: "กรุณากรอกอีเมลและรหัสผ่าน" };
  }
  return signInWith(email, password);
}

export async function demoLoginAction(formData: FormData): Promise<void> {
  const role = formData.get("role") === "staff" ? "staff" : "owner";
  const account = DEMO_ACCOUNTS[role];
  await signInWith(account.email, DEMO_PASSWORD);
}

export async function logoutAction(): Promise<void> {
  await signOut({ redirectTo: "/admin/login" });
}

export async function switchTenantAction(formData: FormData): Promise<void> {
  const session = await auth();
  const requested = String(formData.get("tenantId") ?? "");
  if (session?.user?.id) {
    const ctx = await resolveStaffContext(getPrisma(), session.user.id, requested);
    // ตั้งคุกกี้เฉพาะร้านที่เป็นสมาชิกจริง (ร้านอื่นถูกเมิน)
    if (ctx && ctx.tenantId === requested) {
      (await cookies()).set(ACTIVE_TENANT_COOKIE, ctx.tenantId, {
        httpOnly: true,
        sameSite: "lax",
        path: "/admin",
        maxAge: 60 * 60 * 24 * 30,
      });
    }
  }
  redirect("/admin");
}

const UNAUTH: FormState = { ok: false, message: adminFailureMessage({ code: "UNAUTHENTICATED" }) };

export async function transitionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const staff = await getStaffSession();
  if (!staff) return UNAUTH;
  const action = String(formData.get("action") ?? "");
  if (!["confirm", "complete", "no_show", "cancel"].includes(action)) {
    return { ok: false, message: adminFailureMessage({ code: "INVALID_INPUT" }) };
  }
  const bookingId = String(formData.get("bookingId") ?? "");
  const version = Number(formData.get("expectedVersion"));
  const result = await staffTransition(staff.deps, staff.ctx, bookingId, {
    action: action as "confirm" | "complete" | "no_show" | "cancel",
    ...(Number.isInteger(version) && version > 0 ? { expectedVersion: version } : {}),
  });
  if (!result.ok) return { ok: false, message: adminFailureMessage(result) };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "บันทึกการเปลี่ยนสถานะแล้ว" };
}

export type SlotsResult =
  { ok: true; today: string; days: DayDTO[] } | { ok: false; message: string };

export async function rescheduleSlotsAction(bookingId: string): Promise<SlotsResult> {
  const staff = await getStaffSession();
  if (!staff) return { ok: false, message: UNAUTH.message! };
  const r = await getStaffRescheduleAvailability(staff.deps, staff.ctx, bookingId);
  if (!r.ok) return { ok: false, message: adminFailureMessage(r) };
  return { ok: true, today: r.today, days: toDayDTOs(r.days) };
}

export interface ActionFailure {
  ok: false;
  code: string;
  message: string;
  /** ข้อผิดพลาดรายช่อง (INVALID_INPUT) path เช่น customer.phone */
  issues?: { path: string; message: string }[];
  alternatives?: { startsAt: string; endsAt: string }[];
}

export async function rescheduleAction(
  bookingId: string,
  newStartsAt: string,
  expectedVersion: number,
): Promise<{ ok: true } | ActionFailure> {
  const staff = await getStaffSession();
  if (!staff) return { ok: false, code: "UNAUTHENTICATED", message: UNAUTH.message! };
  const r = await staffReschedule(staff.deps, staff.ctx, bookingId, {
    newStartsAt,
    expectedVersion,
  });
  if (r.ok) {
    revalidatePath("/admin", "layout");
    return { ok: true };
  }
  return {
    ok: false,
    code: r.code,
    message: adminFailureMessage(r),
    ...(r.code === "INVALID_INPUT" ? { issues: r.issues } : {}),
    ...(r.code === "SLOT_TAKEN"
      ? {
          alternatives: r.alternatives.map((a) => ({
            startsAt: a.startsAt.toISOString(),
            endsAt: a.endsAt.toISOString(),
          })),
        }
      : {}),
  };
}

export async function walkInSlotsAction(
  serviceId: string,
  optionIds: string[],
): Promise<SlotsResult> {
  const staff = await getStaffSession();
  if (!staff) return { ok: false, message: UNAUTH.message! };
  const r = await getWalkInAvailability(staff.deps, staff.ctx, { serviceId, optionIds });
  if (!r.ok) return { ok: false, message: adminFailureMessage(r) };
  return { ok: true, today: r.today, days: toDayDTOs(r.days) };
}

export async function createWalkInAction(
  input: StaffCreateInput,
): Promise<{ ok: true; bookingId: string } | ActionFailure> {
  const staff = await getStaffSession();
  if (!staff) return { ok: false, code: "UNAUTHENTICATED", message: UNAUTH.message! };
  const r = await staffCreateBooking(staff.deps, staff.ctx, input);
  if (r.ok) {
    revalidatePath("/admin", "layout");
    return { ok: true, bookingId: r.booking.id };
  }
  return {
    ok: false,
    code: r.code,
    message: adminFailureMessage(r),
    ...(r.code === "INVALID_INPUT" ? { issues: r.issues } : {}),
    ...(r.code === "SLOT_TAKEN"
      ? {
          alternatives: r.alternatives.map((a) => ({
            startsAt: a.startsAt.toISOString(),
            endsAt: a.endsAt.toISOString(),
          })),
        }
      : {}),
  };
}
