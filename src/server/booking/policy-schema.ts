import { z } from "zod";

import type { BookingPolicy } from "@/domain/booking";

const minutes = z
  .int()
  .min(0)
  .max(60 * 24 * 365);

/** Tenant.bookingPolicy (Spec §5) */
export const bookingPolicySchema = z.object({
  slotIntervalMin: z.int().min(5).max(240),
  minLeadMin: minutes,
  maxAdvanceDays: z.int().min(1).max(365),
  cancelCutoffMin: minutes,
  rescheduleCutoffMin: minutes,
  maxReschedules: z.int().min(0).max(20),
  autoConfirm: z.boolean(),
  allowAnyResource: z.boolean(),
  bufferMayExceedClose: z.boolean().default(true),
}) satisfies z.ZodType<BookingPolicy>;

export type BookingPolicyInput = z.input<typeof bookingPolicySchema>;

/** อ่าน bookingPolicy จากฐานข้อมูล ถ้าข้อมูลร้านผิดให้ throw (เป็นความผิดของ seed ไม่ใช่ของลูกค้า) */
export function parseBookingPolicy(value: unknown): BookingPolicy {
  return bookingPolicySchema.parse(value);
}
