import type { PrismaClient } from "@/generated/prisma/client";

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
}

export interface ServiceView {
  id: string;
  name: string;
  description: string | null;
  durationMin: number;
  /** บาทเต็ม (เก็บเป็นสตางค์ในฐานข้อมูล) null = ไม่แสดงราคา */
  priceBaht: number | null;
  mode: "FIXED" | "MULTI_SLOT";
  maxSlots: number | null;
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
} as const;

export async function getTenantBySlug(
  prisma: PrismaClient,
  slug: string,
): Promise<TenantSummary | null> {
  return prisma.tenant.findUnique({ where: { slug }, select: TENANT_SELECT });
}

export async function listTenants(prisma: PrismaClient): Promise<TenantSummary[]> {
  return prisma.tenant.findMany({ select: TENANT_SELECT, orderBy: { slug: "asc" } });
}

export async function listServices(prisma: PrismaClient, tenantId: string): Promise<ServiceView[]> {
  const rows = await prisma.service.findMany({
    where: { tenantId, isActive: true },
    orderBy: [{ priceSatang: "asc" }, { name: "asc" }],
  });
  return rows.map((s) => ({
    id: s.id,
    name: s.name,
    description: s.description,
    durationMin: s.durationMin,
    priceBaht: s.priceSatang === null ? null : Math.round(s.priceSatang / 100),
    mode: s.mode,
    maxSlots: s.maxSlots,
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
