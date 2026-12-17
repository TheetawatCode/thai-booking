/**
 * เวลาว่างสำหรับหน้าจองและหน้าร้าน: คำนวณทั้ง 14 วันในคำขอเดียวด้วย Time Engine ตัวเดียวกับ createBooking
 * ร้านหาจาก slug แล้วกรองทุก query ด้วย tenantId (CLAUDE.md กฎข้อ 3)
 */
import { z } from "zod";

import { bangkokDateKey, type DateKey } from "@/domain/time";

import { listDays, type DayAvailability } from "./availability";
import { invalidInput } from "./input";
import { pickOptions } from "./options";
import { loadServiceContext } from "./service";
import type { BookingDeps, Failure } from "./types";

export const AVAILABILITY_DAYS = 14;

const availabilitySchema = z.object({
  tenantSlug: z.string().min(1).max(64),
  serviceId: z.uuid({ error: "ไม่พบบริการนี้ กรุณาเลือกบริการใหม่" }),
  optionIds: z.array(z.uuid()).max(20).default([]),
});

export type AvailabilityInput = z.input<typeof availabilitySchema>;

export type AvailabilityResult =
  | { ok: true; timezone: string; today: DateKey; days: DayAvailability[] }
  | Extract<Failure, { code: "INVALID_INPUT" | "NOT_FOUND" }>;

const NOT_FOUND = { ok: false, code: "NOT_FOUND" } as const;

export async function getAvailability(
  deps: BookingDeps,
  rawInput: AvailabilityInput,
): Promise<AvailabilityResult> {
  const parsed = availabilitySchema.safeParse(rawInput);
  if (!parsed.success) return invalidInput(parsed.error);
  const input = parsed.data;
  const { prisma, clock } = deps;

  const tenant = await prisma.tenant.findUnique({ where: { slug: input.tenantSlug } });
  if (!tenant) return NOT_FOUND;
  const loaded = await loadServiceContext(prisma, tenant, input.serviceId, true);
  if (!loaded) return NOT_FOUND;
  const picked = pickOptions(loaded.options, input.optionIds);
  if (!picked.ok) return picked;

  const now = clock.now();
  const today = bangkokDateKey(now, tenant.timezone);
  // ขอทุก resource แล้วให้หน้าจอกรองตามที่ลูกค้าเลือก จึงขอครั้งเดียวต่อการเปลี่ยนบริการ/ตัวเลือก
  const days = await listDays(
    prisma,
    loaded.ctx,
    { resourceId: "ANY", options: picked.items, slots: 1 },
    today,
    AVAILABILITY_DAYS,
    now,
  );
  return { ok: true, timezone: tenant.timezone, today, days };
}

export type EarliestResult =
  { ok: true; earliest: Record<string, Date> } | Extract<Failure, { code: "NOT_FOUND" }>;

/** เวลาว่างเร็วสุดของแต่ละ resource (ข้ามทุกบริการที่ทำได้ ไม่ใส่ตัวเลือก) ภายใน 14 วัน ไม่มีว่างเลย = ไม่มี key */
export async function getEarliestByResource(
  deps: BookingDeps,
  input: { tenantSlug: string },
): Promise<EarliestResult> {
  const { prisma, clock } = deps;
  const tenant = await prisma.tenant.findUnique({ where: { slug: input.tenantSlug } });
  if (!tenant) return NOT_FOUND;
  const services = await prisma.service.findMany({
    where: { tenantId: tenant.id, isActive: true },
    select: { id: true },
  });

  const now = clock.now();
  const today = bangkokDateKey(now, tenant.timezone);
  const earliest: Record<string, Date> = {};
  for (const { id } of services) {
    const loaded = await loadServiceContext(prisma, tenant, id, true);
    if (!loaded) continue;
    const days = await listDays(
      prisma,
      loaded.ctx,
      { resourceId: "ANY", options: [], slots: 1 },
      today,
      AVAILABILITY_DAYS,
      now,
      false,
    );
    for (const day of days) {
      for (const slot of day.slots) {
        for (const resourceId of slot.choices[0]?.resourceIds ?? []) {
          const known = earliest[resourceId];
          if (!known || slot.start < known) earliest[resourceId] = slot.start;
        }
      }
    }
  }
  return { ok: true, earliest };
}
