import type { PrismaClient } from "@/generated/prisma/client";
import { hashPassword } from "@/server/auth/password";
import { parseBookingPolicy } from "@/server/booking";

import {
  DEMO_ACCOUNTS,
  DEMO_PASSWORD,
  LEGACY_SERVICE_KEYS,
  TENANTS,
  type TenantSeed,
} from "./data";
import { deterministicUuid } from "./ids";

export { DEMO_ACCOUNTS, DEMO_PASSWORD } from "./data";
export { deterministicUuid } from "./ids";

async function seedTenant(prisma: PrismaClient, t: TenantSeed): Promise<string> {
  parseBookingPolicy(t.policy); // seed ที่ผิดต้องล้มตั้งแต่ตรงนี้ ไม่ใช่ตอนลูกค้าเปิดหน้าร้าน
  const tenantId = deterministicUuid(`tenant/${t.slug}`);
  const tenantData = {
    name: t.name,
    themeKey: t.themeKey,
    timezone: "Asia/Bangkok",
    resourceLabel: t.resourceLabel,
    phone: t.phone,
    bookingPolicy: t.policy,
    isDemo: true,
  };
  await prisma.tenant.upsert({
    where: { slug: t.slug },
    create: { id: tenantId, slug: t.slug, ...tenantData },
    update: tenantData,
  });

  const resourceIds = new Map<string, string>();
  for (const [index, r] of t.resources.entries()) {
    const id = deterministicUuid(`${t.slug}/resource/${r.key}`);
    resourceIds.set(r.key, id);
    const data = { tenantId, name: r.name, kind: r.kind, isActive: true, sortOrder: index };
    await prisma.resource.upsert({ where: { id }, create: { id, ...data }, update: data });
  }

  for (const s of t.services) {
    const id = deterministicUuid(`${t.slug}/service/${s.key}`);
    const data = {
      tenantId,
      name: s.name,
      durationMin: s.durationMin,
      bufferAfterMin: s.bufferAfterMin ?? 0,
      priceSatang: s.priceBaht * 100,
      mode: s.mode ?? "FIXED",
      slotStepMin: s.slotStepMin ?? null,
      maxSlots: s.maxSlots ?? null,
      isActive: true,
    };
    await prisma.service.upsert({ where: { id }, create: { id, ...data }, update: data });
    for (const o of s.options ?? []) {
      const optionId = deterministicUuid(`${t.slug}/service/${s.key}/option/${o.label}`);
      const optionData = {
        serviceId: id,
        label: o.label,
        kind: o.kind,
        extraDurationMin: o.extraDurationMin,
        priceDeltaSatang: o.priceDeltaBaht * 100,
      };
      await prisma.serviceOption.upsert({
        where: { id: optionId },
        create: { id: optionId, ...optionData },
        update: optionData,
      });
    }
    for (const key of s.resources) {
      const resourceId = resourceIds.get(key);
      if (!resourceId) throw new Error(`seed ${t.slug}: บริการ ${s.key} อ้าง resource ${key} ที่ไม่มี`);
      await prisma.resourceService.upsert({
        where: { resourceId_serviceId: { resourceId, serviceId: id } },
        create: { resourceId, serviceId: id },
        update: {},
      });
    }
  }

  const legacyIds = (LEGACY_SERVICE_KEYS[t.slug] ?? []).map((key) =>
    deterministicUuid(`${t.slug}/service/${key}`),
  );
  await prisma.service.deleteMany({
    where: { id: { in: legacyIds }, tenantId, bookings: { none: {} } },
  });

  for (const weekday of t.hours.weekdays) {
    const id = deterministicUuid(`${t.slug}/hours/${weekday}`);
    const data = {
      tenantId,
      resourceId: null,
      weekday,
      opensAt: t.hours.opensAt,
      closesAt: t.hours.closesAt,
      breakStart: null,
      breakEnd: null,
    };
    await prisma.workingHours.upsert({ where: { id }, create: { id, ...data }, update: data });
  }
  return tenantId;
}

/**
 * seed ร้านรอบ 1 และบัญชี Demo รันซ้ำได้: ทุกแถวมี id แบบ deterministic แล้ว upsert
 * (ไม่ลบแถวที่หายไปจาก seed และไม่แตะนัด ลูกค้า หรือข้อมูลที่สร้างระหว่างใช้งาน)
 */
export async function seedDemo(prisma: PrismaClient): Promise<void> {
  const tenantIds: string[] = [];
  for (const tenant of TENANTS) tenantIds.push(await seedTenant(prisma, tenant));

  for (const account of Object.values(DEMO_ACCOUNTS)) {
    const existing = await prisma.staffUser.findUnique({ where: { email: account.email } });
    // ตั้งรหัสผ่านเฉพาะตอนสร้างครั้งแรก รันซ้ำแล้ว hash เดิมไม่เปลี่ยน
    const user =
      existing ??
      (await prisma.staffUser.create({
        data: {
          id: deterministicUuid(`staff/${account.email}`),
          email: account.email,
          name: account.name,
          passwordHash: await hashPassword(DEMO_PASSWORD),
        },
      }));
    for (const tenantId of tenantIds) {
      await prisma.membership.upsert({
        where: { staffUserId_tenantId: { staffUserId: user.id, tenantId } },
        create: { staffUserId: user.id, tenantId, role: account.role },
        update: { role: account.role },
      });
    }
  }
}
