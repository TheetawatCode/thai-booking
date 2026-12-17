import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { bookingPolicySchema } from "@/server/booking";
import { verifyPassword } from "@/server/auth/password";
import { createPrismaClient } from "@/server/db";
import { DEMO_ACCOUNTS, DEMO_PASSWORD, deterministicUuid, seedDemo } from "@/server/seed";
import { getTenantBySlug, listResources, listServices } from "@/server/tenant";
import { optionSummary } from "@/domain/booking";
import { getAvailableSlots, instantAt } from "@/domain/time";

import { resetDatabase } from "./helpers/fixtures";

const prisma = createPrismaClient();

beforeEach(async () => {
  await resetDatabase(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function counts() {
  const [tenant, resource, service, option, link, hours, user, membership] = await Promise.all([
    prisma.tenant.count(),
    prisma.resource.count(),
    prisma.service.count(),
    prisma.serviceOption.count(),
    prisma.resourceService.count(),
    prisma.workingHours.count(),
    prisma.staffUser.count(),
    prisma.membership.count(),
  ]);
  return { tenant, resource, service, option, link, hours, user, membership };
}

async function tenantBySlug(slug: string) {
  const tenant = await getTenantBySlug(prisma, slug);
  if (!tenant) throw new Error(`ไม่พบร้าน ${slug} หลัง seed`);
  return tenant;
}

describe("deterministicUuid", () => {
  it("คีย์เดียวกันได้ UUID เดิมเสมอ และเป็น UUID v5", () => {
    const id = deterministicUuid("lawan-atelier/resource/ploy");
    expect(id).toBe(deterministicUuid("lawan-atelier/resource/ploy"));
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it("คีย์ต่างกันได้ UUID ต่างกัน", () => {
    expect(deterministicUuid("a")).not.toBe(deterministicUuid("b"));
  });
});

describe("pnpm db:seed (seedDemo)", () => {
  it("รันซ้ำได้โดยจำนวนแถวทุกตารางเท่าเดิม ไม่ซ้อน (idempotent)", async () => {
    await seedDemo(prisma);
    const first = await counts();
    await seedDemo(prisma);
    await seedDemo(prisma);
    expect(await counts()).toEqual(first);
    expect(first.tenant).toBe(3);
  });

  it("รันซ้ำแล้วแก้ข้อมูลที่ถูกเปลี่ยนมือกลับเป็นค่าใน seed โดยไม่สร้างแถวใหม่", async () => {
    await seedDemo(prisma);
    await prisma.tenant.update({ where: { slug: "court-one" }, data: { name: "แก้ชื่อ" } });
    await prisma.service.updateMany({ where: { name: "ทรีตเมนต์" }, data: { durationMin: 5 } });
    const before = await counts();

    await seedDemo(prisma);

    expect((await tenantBySlug("court-one")).name).toBe("คอร์ทวัน แบดมินตัน");
    const treatment = await prisma.service.findFirstOrThrow({ where: { name: "ทรีตเมนต์" } });
    expect(treatment.durationMin).toBe(45);
    expect(await counts()).toEqual(before);
  });

  it("มี 3 ร้านรอบ 1 ที่ใช้ธีมตาม design system", async () => {
    await seedDemo(prisma);
    const tenants = await prisma.tenant.findMany({ orderBy: { slug: "asc" } });
    expect(tenants.map((t) => [t.slug, t.themeKey, t.resourceLabel])).toEqual([
      ["court-one", "court", "คอร์ต"],
      ["lawan-atelier", "salon", "สไตลิสต์"],
      ["puifai-pet", "pet", "ช่างกรูม"],
    ]);
    expect(tenants.every((t) => t.isDemo && t.timezone === "Asia/Bangkok")).toBe(true);
    expect(await prisma.tenant.count({ where: { slug: "chang-kao" } })).toBe(0);
  });

  it("bookingPolicy ของทุกร้านผ่าน Zod schema", async () => {
    await seedDemo(prisma);
    for (const t of await prisma.tenant.findMany()) {
      expect(bookingPolicySchema.safeParse(t.bookingPolicy).success).toBe(true);
    }
  });

  it("LAWAN ATELIER: สไตลิสต์ 3 คนและบริการ 5 รายการ ราคาเป็นสตางค์ ระยะเวลาตามกำหนด", async () => {
    await seedDemo(prisma);
    const tenant = await tenantBySlug("lawan-atelier");

    const resources = await listResources(prisma, tenant.id);
    expect(resources.map((r) => [r.name, r.kind])).toEqual([
      ["คุณพลอย", "PERSON"],
      ["คุณแม็กซ์", "PERSON"],
      ["คุณจูน", "PERSON"],
    ]);

    const services = await prisma.service.findMany({
      where: { tenantId: tenant.id },
      orderBy: { name: "asc" },
    });
    const byName = Object.fromEntries(services.map((s) => [s.name, s]));
    expect(Object.keys(byName).toSorted()).toEqual(
      ["ตัดผมสั้น", "ตัดผมยาว + ไดร์", "ทำสีบาลายาจ", "ทรีตเมนต์", "โกนหนวด"].toSorted(),
    );
    expect([byName["ตัดผมสั้น"]!.durationMin, byName["ตัดผมสั้น"]!.priceSatang]).toEqual([60, 120_000]);
    expect([byName["ตัดผมยาว + ไดร์"]!.durationMin, byName["ตัดผมยาว + ไดร์"]!.priceSatang]).toEqual([
      75, 150_000,
    ]);
    expect([byName["ทำสีบาลายาจ"]!.durationMin, byName["ทำสีบาลายาจ"]!.priceSatang]).toEqual([
      180, 450_000,
    ]);
    expect([byName["ทรีตเมนต์"]!.durationMin, byName["ทรีตเมนต์"]!.priceSatang]).toEqual([45, 180_000]);
    expect([byName["โกนหนวด"]!.durationMin, byName["โกนหนวด"]!.priceSatang]).toEqual([30, 80_000]);
    expect(services.every((s) => s.mode === "FIXED")).toBe(true);
  });

  it("LAWAN ATELIER: ทุกบริการมีสไตลิสต์ทำได้อย่างน้อยหนึ่งคน ทำให้เลือก 'ไม่ระบุ' ได้", async () => {
    await seedDemo(prisma);
    const tenant = await tenantBySlug("lawan-atelier");
    for (const s of await listServices(prisma, tenant.id)) {
      expect(await prisma.resourceService.count({ where: { serviceId: s.id } })).toBeGreaterThan(0);
    }
  });

  it("LAWAN ATELIER: เปิด 10:00–20:00 ทุกวันยกเว้นวันจันทร์", async () => {
    await seedDemo(prisma);
    const tenant = await tenantBySlug("lawan-atelier");
    const rows = await prisma.workingHours.findMany({
      where: { tenantId: tenant.id },
      orderBy: { weekday: "asc" },
    });
    expect(rows.map((r) => r.weekday)).toEqual([0, 2, 3, 4, 5, 6]);
    expect(rows.every((r) => r.resourceId === null)).toBe(true);
    expect(rows.every((r) => r.opensAt === "10:00" && r.closesAt === "20:00")).toBe(true);
  });

  it("court-one: คอร์ต 1–4 เปิด 16:00–01:00 ชั่วโมงละ 180 บาท จองต่อเนื่อง 1–3 ชั่วโมง", async () => {
    await seedDemo(prisma);
    const tenant = await tenantBySlug("court-one");

    const resources = await listResources(prisma, tenant.id);
    expect(resources.map((r) => [r.name, r.kind])).toEqual([
      ["คอร์ต 1", "COURT"],
      ["คอร์ต 2", "COURT"],
      ["คอร์ต 3", "COURT"],
      ["คอร์ต 4", "COURT"],
    ]);

    const services = await prisma.service.findMany({ where: { tenantId: tenant.id } });
    expect(services).toHaveLength(1);
    expect(services[0]).toMatchObject({
      mode: "MULTI_SLOT",
      durationMin: 60,
      slotStepMin: 60,
      maxSlots: 3,
      priceSatang: 18_000,
    });
    expect(await prisma.resourceService.count({ where: { serviceId: services[0]!.id } })).toBe(4);

    const hours = await prisma.workingHours.findMany({ where: { tenantId: tenant.id } });
    expect(hours).toHaveLength(7);
    expect(hours.every((h) => h.opensAt === "16:00" && h.closesAt === "01:00")).toBe(true);
  });

  it("court-one: Time Engine คืนเวลาว่างตั้งแต่ 16:00 ถึงชั่วโมงสุดท้ายที่จบ 01:00 ข้ามเที่ยงคืน", async () => {
    await seedDemo(prisma);
    const tenant = await tenantBySlug("court-one");
    const [service] = await prisma.service.findMany({ where: { tenantId: tenant.id } });
    const resources = await listResources(prisma, tenant.id);
    const workingHours = await prisma.workingHours.findMany({ where: { tenantId: tenant.id } });
    const row = await prisma.tenant.findUniqueOrThrow({ where: { id: tenant.id } });
    const policy = bookingPolicySchema.parse(row.bookingPolicy);

    // พุธ 13 ม.ค. 2570 (ค.ศ. 2027) ตอนเที่ยงวัน
    const slots = getAvailableSlots({
      tenant: { timezone: "Asia/Bangkok", bookingPolicy: policy },
      service: service!,
      options: [],
      resourceId: "ANY",
      resources,
      date: "2027-01-13",
      now: instantAt("2027-01-13", "12:00"),
      workingHours,
      timeOff: [],
      existingBookings: [],
    });

    expect(slots[0]?.start).toEqual(instantAt("2027-01-13", "16:00"));
    expect(slots[0]?.choices.map((c) => c.slots)).toEqual([1, 2, 3]);
    const last = slots.at(-1)!;
    // ชั่วโมงสุดท้ายเริ่ม 00:00 ของวันถัดไปและจบ 01:00 พอดีเวลาปิด
    expect(last.start).toEqual(instantAt("2027-01-14", "00:00"));
    expect(last.choices.map((c) => c.slots)).toEqual([1]);
    expect(last.choices[0]?.end).toEqual(new Date(last.start.getTime() + 3_600_000));
  });

  it("puifai-pet: ช่างกรูม 2 คน บริการเดียว 'อาบน้ำ + ตัดขน' ฐาน 450 บาท 60 นาที พร้อมขนาด S/M/L เป็น VARIANT", async () => {
    await seedDemo(prisma);
    const tenant = await tenantBySlug("puifai-pet");

    expect(await listResources(prisma, tenant.id)).toHaveLength(2);

    const services = await prisma.service.findMany({
      where: { tenantId: tenant.id },
      include: { options: { orderBy: { extraDurationMin: "asc" } } },
    });
    expect(services).toHaveLength(1);
    const [service] = services;
    expect(service).toMatchObject({
      name: "อาบน้ำ + ตัดขน",
      durationMin: 60,
      priceSatang: 45_000,
      bufferAfterMin: 15,
      mode: "FIXED",
    });
    expect(
      service!.options.map((o) => [o.label, o.kind, o.extraDurationMin, o.priceDeltaSatang]),
    ).toEqual([
      ["S", "VARIANT", 0, 0],
      ["M", "VARIANT", 30, 20_000],
      ["L", "VARIANT", 60, 45_000],
    ]);
    expect(await prisma.resourceService.count({ where: { serviceId: service!.id } })).toBe(2);

    // รวมแล้วได้ 450/650/900 บาท และ 60/90/120 นาทีเท่าเดิม
    expect(service!.options.map((o) => optionSummary(service!, o))).toEqual([
      { durationMin: 60, priceBaht: 450 },
      { durationMin: 90, priceBaht: 650 },
      { durationMin: 120, priceBaht: 900 },
    ]);
  });

  it("puifai-pet: seed ซ้ำไม่ซ้อนตัวเลือก และลบบริการ 3 ขนาดของ seed รุ่นก่อนที่ยังไม่มีนัดออก", async () => {
    await seedDemo(prisma);
    const tenant = await tenantBySlug("puifai-pet");
    const legacyId = deterministicUuid("puifai-pet/service/size-m");
    await prisma.service.create({
      data: { id: legacyId, tenantId: tenant.id, name: "กรูมมิ่ง ขนาด M", durationMin: 90 },
    });

    await seedDemo(prisma);
    await seedDemo(prisma);

    expect(await prisma.service.count({ where: { tenantId: tenant.id } })).toBe(1);
    expect(await prisma.serviceOption.count()).toBe(3);
  });

  it("เนื้อหา seed ใช้ข้อมูลสมมติเท่านั้น (เบอร์ 08X-555-XXXX, อีเมล example.com / .test)", async () => {
    await seedDemo(prisma);
    const users = await prisma.staffUser.findMany();
    for (const u of users) expect(u.email).toMatch(/@demo\.thai-booking\.test$/);
    expect(await prisma.customer.count()).toBe(0);
  });
});

describe("บัญชี Demo", () => {
  it("owner เป็น OWNER และ staff เป็น STAFF ของทั้ง 3 ร้าน", async () => {
    await seedDemo(prisma);
    const owner = await prisma.staffUser.findUniqueOrThrow({
      where: { email: DEMO_ACCOUNTS.owner.email },
      include: { memberships: true },
    });
    const staff = await prisma.staffUser.findUniqueOrThrow({
      where: { email: DEMO_ACCOUNTS.staff.email },
      include: { memberships: true },
    });
    expect(owner.memberships).toHaveLength(3);
    expect(owner.memberships.every((m) => m.role === "OWNER")).toBe(true);
    expect(staff.memberships).toHaveLength(3);
    expect(staff.memberships.every((m) => m.role === "STAFF")).toBe(true);
    expect(new Set(owner.memberships.map((m) => m.tenantId)).size).toBe(3);
  });

  it("เก็บรหัสผ่านเป็น hash ที่ตรวจผ่านเฉพาะรหัสที่ถูก", async () => {
    await seedDemo(prisma);
    const owner = await prisma.staffUser.findUniqueOrThrow({
      where: { email: DEMO_ACCOUNTS.owner.email },
    });
    expect(owner.passwordHash).not.toContain(DEMO_PASSWORD);
    expect(await verifyPassword(DEMO_PASSWORD, owner.passwordHash)).toBe(true);
    expect(await verifyPassword("รหัสผิด", owner.passwordHash)).toBe(false);
  });

  it("รัน seed ซ้ำแล้ว hash และ id ของบัญชีเดิมไม่เปลี่ยน", async () => {
    await seedDemo(prisma);
    const before = await prisma.staffUser.findMany({ orderBy: { email: "asc" } });
    await seedDemo(prisma);
    const after = await prisma.staffUser.findMany({ orderBy: { email: "asc" } });
    expect(after).toEqual(before);
  });
});
