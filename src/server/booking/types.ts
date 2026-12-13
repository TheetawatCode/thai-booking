import type { BookingStatus, PolicyReason } from "@/domain/booking";
import type { Clock } from "@/domain/time";
import type { PrismaClient } from "@/generated/prisma/client";

export interface BookingDeps {
  prisma: PrismaClient;
  clock: Clock;
}

/** ลูกค้าอ้างถึงนัดด้วย slug ของร้านใน URL + manage token */
export interface TokenBookingRef {
  by: "token";
  tenantSlug: string;
  token: string;
}

/** พนักงานอ้างถึงนัดด้วย id โดย tenantId ต้องมาจาก Membership ของผู้ใช้ ไม่ใช่จาก client */
export interface StaffBookingRef {
  by: "staff";
  tenantId: string;
  bookingId: string;
}

export type BookingRef = TokenBookingRef | StaffBookingRef;

export interface BookingView {
  id: string;
  tenantId: string;
  resourceId: string;
  serviceId: string;
  customerId: string;
  startsAt: Date;
  endsAt: Date;
  status: BookingStatus;
  rescheduleCount: number;
  version: number;
}

export interface Alternative {
  startsAt: Date;
  endsAt: Date;
}

export type Failure =
  | { ok: false; code: "INVALID_INPUT"; issues: { path: string; message: string }[] }
  | { ok: false; code: "NOT_FOUND" }
  | { ok: false; code: "TOKEN_EXPIRED" }
  | { ok: false; code: "ANY_NOT_ALLOWED" }
  | { ok: false; code: "SLOT_UNAVAILABLE" }
  | { ok: false; code: "SLOT_TAKEN"; alternatives: Alternative[] }
  | { ok: false; code: "VERSION_CONFLICT"; currentVersion: number }
  | { ok: false; code: PolicyReason }
  | { ok: false; code: "INVALID_TRANSITION" }
  | { ok: false; code: "NOT_STARTED_YET" };

export type FailureCode = Failure["code"];
type FailureOf<C extends FailureCode> = Extract<Failure, { code: C }>;

export type CreateBookingResult =
  | { ok: true; booking: BookingView; manageToken: string }
  | FailureOf<
      "INVALID_INPUT" | "NOT_FOUND" | "ANY_NOT_ALLOWED" | "SLOT_UNAVAILABLE" | "SLOT_TAKEN"
    >;

export type RescheduleBookingResult =
  | { ok: true; booking: BookingView }
  | FailureOf<
      | "INVALID_INPUT"
      | "NOT_FOUND"
      | "TOKEN_EXPIRED"
      | "SLOT_UNAVAILABLE"
      | "SLOT_TAKEN"
      | "VERSION_CONFLICT"
      | PolicyReason
    >;

export type CancelBookingResult =
  | { ok: true; booking: BookingView }
  | FailureOf<
      | "INVALID_INPUT"
      | "NOT_FOUND"
      | "TOKEN_EXPIRED"
      | "VERSION_CONFLICT"
      | "INVALID_TRANSITION"
      | PolicyReason
    >;

export type TransitionStatusResult =
  | { ok: true; booking: BookingView }
  | FailureOf<
      "INVALID_INPUT" | "NOT_FOUND" | "VERSION_CONFLICT" | "INVALID_TRANSITION" | "NOT_STARTED_YET"
    >;
