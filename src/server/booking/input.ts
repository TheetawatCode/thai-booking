import { z } from "zod";

import { NOTE_MAX_LENGTH, noteLength, noteTooLongMessage } from "@/domain/booking";

import type { Failure } from "./types";

const isoInstant = z.iso.datetime({
  offset: true,
  error: "เวลานัดไม่ถูกต้อง กรุณาเลือกเวลาจากรายการใหม่อีกครั้ง",
});

const phone = z
  .string({ error: "กรุณากรอกเบอร์โทรศัพท์" })
  .transform((value) => value.replace(/[\s-]/g, ""))
  .pipe(
    z
      .string()
      .regex(/^0\d{8,9}$/, { error: "เบอร์โทรต้องเป็นตัวเลข 9–10 หลักขึ้นต้นด้วย 0 เช่น 0815551234" }),
  );

export const customerSchema = z.object({
  name: z
    .string({ error: "กรุณากรอกชื่อ" })
    .trim()
    .min(1, { error: "กรุณากรอกชื่อ" })
    .max(100, { error: "ชื่อยาวได้ไม่เกิน 100 ตัวอักษร" }),
  phone,
  email: z
    .email({ error: "อีเมลไม่ถูกต้อง ตัวอย่างที่ถูก: name@example.com" })
    .max(254)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  /** หมายเหตุ ≤ 300 ตัวอักษร (ไม่ใช่ข้อมูลสุขภาพ/อ่อนไหว) */
  note: z
    .string()
    .optional()
    .superRefine((v, ctx) => {
      const n = noteLength(v?.trim() ?? "");
      if (n > NOTE_MAX_LENGTH) ctx.addIssue({ code: "custom", message: noteTooLongMessage(n) });
    }),
});

export const createBookingSchema = z.object({
  tenantSlug: z.string().min(1).max(64),
  serviceId: z.uuid({ error: "ไม่พบบริการนี้ กรุณาเลือกบริการใหม่" }),
  resourceId: z.union([z.literal("ANY"), z.uuid()], {
    error: "กรุณาเลือกผู้ให้บริการ หรือเลือก “ไม่ระบุ”",
  }),
  optionIds: z.array(z.uuid()).max(20).default([]),
  /** MULTI_SLOT: จำนวนช่วงต่อเนื่อง (FIXED ใช้ 1) */
  slots: z.int().min(1).max(24).default(1),
  startsAt: isoInstant,
  customer: customerSchema,
});
export type CreateBookingInput = z.input<typeof createBookingSchema>;

export const rescheduleBookingSchema = z.object({
  newStartsAt: isoInstant,
  /** version ที่ผู้ใช้เห็นตอนเปิดหน้า (optimistic locking) */
  expectedVersion: z.int().min(1),
});
export type RescheduleBookingInput = z.input<typeof rescheduleBookingSchema>;

export const cancelBookingSchema = z.object({
  expectedVersion: z.int().min(1).optional(),
  reason: z.string().trim().max(500).optional(),
});
export type CancelBookingInput = z.input<typeof cancelBookingSchema>;

export const transitionStatusSchema = z.object({
  action: z.enum(["confirm", "complete", "no_show", "cancel"]),
  expectedVersion: z.int().min(1).optional(),
});
export type TransitionStatusInput = z.input<typeof transitionStatusSchema>;

export function invalidInput(error: z.ZodError): Extract<Failure, { code: "INVALID_INPUT" }> {
  return {
    ok: false,
    code: "INVALID_INPUT",
    issues: error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
  };
}
