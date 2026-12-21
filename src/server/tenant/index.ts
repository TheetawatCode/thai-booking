import { openUntil } from "@/domain/time";
import type { PrismaClient } from "@/generated/prisma/client";
import { parseBookingPolicy } from "@/server/booking/policy-schema";

/**
 * อ่านข้อมูลร้านฝั่งลูกค้า (CLAUDE.md กฎข้อ 3): หา tenant จาก slug เท่านั้น
 * แล้วทุก query ต่อจากนั้นกรองด้วย tenantId ที่ได้จากผลนั้น ห้ามรับ tenantId จาก client
 */
export interface TenantSummary {
  id: string;
  slug: string;
  name: string;
  themeKey: string;
  resourceLabel: string;
  /** ให้ลูกค้าเลือก "ไม่ระบุ" ได้หรือไม่ (bookingPolicy.allowAnyResource) */
  allowAnyResource: boolean;
}

export interface ServiceView {
  id: string;
  name: string;
  description: string | null;
  durationMin: number;
  /** บาทเต็ม (เก็บเป็นสตางค์ในฐานข้อมูล) null = ไม่แสดงราคา */
  priceBaht: number | null;
  priceSatang: number | null;
  mode: "FIXED" | "MULTI_SLOT";
  maxSlots: number | null;
  slotStepMin: number | null;
  /** ตัวเลือกของบริการ (ขนาด ฯลฯ) เรียงตามระยะเวลาที่เพิ่มแล้วราคา */
  options: OptionView[];
  /** resource ที่ทำบริการนี้ได้ (เฉพาะที่เปิดใช้งาน) */
  resourceIds: string[];
}

export interface OptionView {
  id: string;
  label: string;
  kind: "VARIANT" | "ADDON";
  extraDurationMin: number;
  priceDeltaSatang: number;
}

export interface ResourceView {
  id: string;
  name: string;
  kind: "PERSON" | "ROOM" | "COURT" | "BAY";
  sortOrder: number;
}

const TENANT_SELECT = {
  id: true,
  slug: true,
  name: true,
  themeKey: true,
  resourceLabel: true,
  bookingPolicy: true,
} as const;

function toSummary(row: {
  id: string;
  slug: string;
  name: string;
  themeKey: string;
  resourceLabel: string;
  bookingPolicy: unknown;
}): TenantSummary {
  const { bookingPolicy, ...rest } = row;
  return { ...rest, allowAnyResource: parseBookingPolicy(bookingPolicy).allowAnyResource };
}

export async function getTenantBySlug(
  prisma: PrismaClient,
  slug: string,
): Promise<TenantSummary | null> {
  const row = await prisma.tenant.findUnique({ where: { slug }, select: TENANT_SELECT });
  return row ? toSummary(row) : null;
}

export async function listTenants(prisma: PrismaClient): Promise<TenantSummary[]> {
  const rows = await prisma.tenant.findMany({ select: TENANT_SELECT, orderBy: { slug: "asc" } });
  return rows.map(toSummary);
}

export async function listServices(prisma: PrismaClient, tenantId: string): Promise<ServiceView[]> {
  const rows = await prisma.service.findMany({
    where: { tenantId, isActive: true },
    include: {
      options: { orderBy: [{ extraDurationMin: "asc" }, { priceDeltaSatang: "asc" }] },
      resources: {
        where: { resource: { isActive: true, tenantId } },
        select: { resourceId: true },
      },
    },
    orderBy: [{ priceSatang: "asc" }, { name: "asc" }],
  });
  return rows.map((s) => ({
    id: s.id,
    name: s.name,
    description: s.description,
    durationMin: s.durationMin,
    priceBaht: s.priceSatang === null ? null : Math.round(s.priceSatang / 100),
    priceSatang: s.priceSatang,
    mode: s.mode,
    maxSlots: s.maxSlots,
    slotStepMin: s.slotStepMin,
    resourceIds: s.resources.map((r) => r.resourceId),
    options: s.options.map((o) => ({
      id: o.id,
      label: o.label,
      kind: o.kind,
      extraDurationMin: o.extraDurationMin,
      priceDeltaSatang: o.priceDeltaSatang,
    })),
  }));
}

export async function listResources(
  prisma: PrismaClient,
  tenantId: string,
): Promise<ResourceView[]> {
  return prisma.resource.findMany({
    where: { tenantId, isActive: true },
    select: { id: true, name: true, kind: true, sortOrder: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
}

/** ข้อความ “เปิดถึง HH:MM” ของร้านจากเวลาทำการและวันหยุดของร้านในฐานข้อมูล (resourceId = null) */
export async function getOpeningLabel(
  prisma: PrismaClient,
  tenant: { id: string; timezone?: string },
  now: Date,
) {
  const [hours, timeOff] = await Promise.all([
    prisma.workingHours.findMany({ where: { tenantId: tenant.id, resourceId: null } }),
    prisma.timeOff.findMany({
      where: {
        tenantId: tenant.id,
        resourceId: null,
        startsAt: { lt: new Date(now.getTime() + 2 * 86_400_000) },
        endsAt: { gt: new Date(now.getTime() - 2 * 86_400_000) },
      },
    }),
  ]);
  return openUntil({
    shopHours: hours,
    timeOff: timeOff.map((t) => ({ startsAt: t.startsAt, endsAt: t.endsAt })),
    now,
  });
}
