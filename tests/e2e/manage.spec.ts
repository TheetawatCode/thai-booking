/**
 * M5b: หน้ายืนยันเต็มรูปแบบ หน้าจัดการนัด (ดู ยกเลิก เลื่อน) หมายเหตุ PDPA และคีย์บอร์ด
 * ข้อมูลที่เทสต์สร้างใช้ชื่อ “คุณทดสอบ …” และถูกล้างใน global-setup ทุกรอบ (scripts/e2e-db.ts)
 * นัดที่ต้องมีเวลาเฉพาะ (เลย cutoff) สร้างตรงในฐานข้อมูลเพราะผ่านหน้าจองปกติไม่ได้ (minLead 120 > cutoff ไม่ถึง 180)
 */
import type { Locator, Page } from "@playwright/test";

import { expect, test } from "./helpers/fixtures";
import {
  confirm,
  expectBookingDone,
  expectNoSeriousAxeViolations,
  expectStep,
  fillContact,
  next,
  pickDay,
  pickTime,
  projectIndex,
} from "./helpers/booking";
import { createBookingInDb, inspectBooking, tokenFromUrl } from "./helpers/db";

const SHOPS = [
  { slug: "lawan-atelier", name: "LAWAN ATELIER", phone: "02-555-0101" },
  { slug: "court-one", name: "คอร์ทวัน แบดมินตัน", phone: "02-555-0102" },
  { slug: "puifai-pet", name: "ปุยฝ้าย เพ็ทกรูมมิ่ง", phone: "02-555-0103" },
] as const;

const manageUrl = (slug: string, token: string, query = "") => `/${slug}/manage/${token}${query}`;

test.describe("หน้ายืนยันและจัดการนัด (LAWAN ATELIER)", () => {
  test("จองแล้วเปิดลิงก์จัดการนัด เลื่อนนัดได้ ยกเลิกได้ และงานแจ้งเตือนเปลี่ยนตาม (axe ผ่านทุกหน้า)", async ({
    page,
  }, testInfo) => {
    const p = projectIndex(testInfo);
    // คุณจูนทำ “ตัดผมยาว + ไดร์” และไม่มีเทสต์อื่นจองคุณจูน แต่ละโปรเจกต์ใช้คนละวัน
    await page.goto("/lawan-atelier/book");
    await page.getByRole("radio", { name: /ตัดผมยาว/ }).check();
    await next(page);
    await page.getByRole("radio", { name: "คุณจูน" }).check();
    await next(page);
    await pickDay(page, 2 + p);
    await pickTime(page, 0);
    await next(page);
    await fillContact(page, "คุณทดสอบ จัดการนัด");
    await page.getByLabel(/อีเมล/).fill("test@example.com");
    await next(page);
    await confirm(page);

    // --- หน้ายืนยันเต็มรูปแบบ ---
    await expectBookingDone(page, "lawan-atelier");
    const token = tokenFromUrl(page.url());
    await expect(page.getByTestId("booking-status")).toContainText("ยืนยันแล้ว");
    await expect(page.getByTestId("booking-detail")).toContainText("ตัดผมยาว");
    await expect(page.getByTestId("keep-link")).toContainText("เก็บลิงก์");
    const calendar = page.getByRole("link", { name: "เพิ่มลงปฏิทิน" });
    await expect(calendar).toHaveAttribute("href", `/lawan-atelier/manage/${token}/calendar.ics`);
    const ics = await page.request.get(`/lawan-atelier/manage/${token}/calendar.ics`);
    expect(ics.status()).toBe(200);
    expect(ics.headers()["content-type"]).toContain("text/calendar");
    expect(await ics.text()).toMatch(/DTSTART;TZID=Asia\/Bangkok:\d{8}T\d{6}/);
    await expectNoSeriousAxeViolations(page);

    // ผูก LINE แบบจำลอง: ตั้ง contactLineUserId ปลอมในฐานข้อมูล และหน้าบอกสถานะทั้งไอคอนและคำ
    expect(inspectBooking(token).booking.contactLineUserId).toBeNull();
    await page.getByRole("button", { name: "ผูก LINE (จำลอง)" }).click();
    await expect(page.getByTestId("line-status")).toContainText("ผูก LINE แล้ว (จำลอง)");
    expect(inspectBooking(token).booking.contactLineUserId).toMatch(/^Umock/);
    await expectNoSeriousAxeViolations(page);

    // --- หน้าจัดการนัด ---
    await page.getByRole("link", { name: "จัดการนัดนี้" }).click();
    await expect(page).toHaveURL(new RegExp(`/manage/${token}$`));
    await expect(page.getByRole("heading", { level: 1, name: "จัดการนัด" })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.getByRole("link", { name: "เลื่อนนัด" })).toBeVisible();
    await expect(page.getByRole("button", { name: "ยกเลิกนัด" })).toBeVisible();
    await expectNoSeriousAxeViolations(page);
    const before = inspectBooking(token);
    const reminders = before.jobs.filter((j) => j.template.startsWith("REMINDER"));
    expect(reminders.length).toBeGreaterThan(0);
    expect(reminders.every((j) => j.status === "PENDING")).toBe(true);

    // --- เลื่อนนัด ---
    await page.getByRole("link", { name: "เลื่อนนัด" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "เลื่อนนัด" })).toBeVisible();
    await expect(page.getByRole("button", { name: "ยืนยันเลื่อนนัด" })).toBeDisabled();
    await pickDay(page, 7 + p);
    const newTime = await pickTime(page, 1);
    await expect(page.getByTestId("reschedule-summary")).toContainText(newTime);
    await expectNoSeriousAxeViolations(page);
    await page.getByRole("button", { name: "ยืนยันเลื่อนนัด" }).click();

    const rescheduled = page.getByTestId("done-banner");
    await expect(rescheduled).toContainText("เลื่อนนัดเรียบร้อยแล้ว");
    await expect(page).toHaveURL(new RegExp(`/manage/${token}\\?done=rescheduled$`));
    await expect(rescheduled).toContainText(newTime);
    await expectNoSeriousAxeViolations(page);

    const afterReschedule = inspectBooking(token);
    expect(afterReschedule.booking.rescheduleCount).toBe(1);
    expect(afterReschedule.booking.startsAt).not.toBe(before.booking.startsAt);
    const newStart = new Date(afterReschedule.booking.startsAt).getTime();
    const pending = afterReschedule.jobs.filter(
      (j) => j.template.startsWith("REMINDER") && j.status === "PENDING",
    );
    const cancelled = afterReschedule.jobs.filter(
      (j) => j.template.startsWith("REMINDER") && j.status === "CANCELLED",
    );
    expect(cancelled).toHaveLength(reminders.length); // งานเตือนตามเวลาเดิมถูกยกเลิกครบ
    expect(pending).toHaveLength(reminders.length); // และมีงานใหม่ตามเวลาใหม่
    for (const job of pending) {
      const hours = job.template === "REMINDER_24H" ? 24 : 2;
      expect(new Date(job.sendAt).getTime()).toBe(newStart - hours * 3_600_000);
    }
    // ผูก LINE แล้ว จึงมีข้อความ “เลื่อนนัด” ทาง LINE ด้วย
    expect(afterReschedule.jobs.map((j) => `${j.template}:${j.channel}:${j.status}`)).toEqual(
      expect.arrayContaining(["RESCHEDULED:EMAIL:PENDING", "RESCHEDULED:LINE:PENDING"]),
    );

    // --- ยกเลิกนัด (ยืนยันสองขั้น) ---
    await page.getByRole("button", { name: "ยกเลิกนัด" }).click();
    await expect(page.getByTestId("cancel-confirm")).toContainText("ยกเลิกนัดนี้ใช่ไหม");
    await page.getByRole("button", { name: "ไม่ยกเลิก" }).click();
    await expect(page.getByTestId("cancel-confirm")).toHaveCount(0);
    expect(inspectBooking(token).booking.status).toBe("CONFIRMED");

    await page.getByRole("button", { name: "ยกเลิกนัด" }).click();
    await page.getByRole("button", { name: "ยืนยันยกเลิกนัด" }).click();
    await expect(page.getByTestId("done-banner")).toContainText("ยกเลิกนัดเรียบร้อยแล้ว");
    await expect(page.getByTestId("booking-status")).toContainText("ยกเลิก");
    await expect(page.getByRole("button", { name: "ยกเลิกนัด" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "เลื่อนนัด" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "เพิ่มลงปฏิทิน" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "จองใหม่" })).toBeVisible();
    await expectNoSeriousAxeViolations(page);

    const afterCancel = inspectBooking(token);
    expect(afterCancel.booking.status).toBe("CANCELLED");
    expect(
      afterCancel.jobs.filter((j) => j.template.startsWith("REMINDER") && j.status === "PENDING"),
    ).toHaveLength(0);
    expect(afterCancel.jobs.map((j) => `${j.template}:${j.channel}:${j.status}`)).toEqual(
      expect.arrayContaining(["CANCELLED:EMAIL:PENDING", "CANCELLED:LINE:PENDING"]),
    );
  });
});

test.describe("นัดที่เลย cutoff เห็นเหตุผลที่ทำไม่ได้", () => {
  for (const shop of SHOPS) {
    test(`${shop.slug}: ยกเลิกและเลื่อนไม่ได้ พร้อมข้อความไทยอธิบาย (axe ผ่าน)`, async ({ page }) => {
      // อีก 90 นาที < cutoff 180 นาที
      const { token } = createBookingInDb(shop.slug, "minutes:90");
      await page.goto(manageUrl(shop.slug, token));
      await expect(page.getByRole("heading", { level: 1, name: "จัดการนัด" })).toBeVisible();
      await expect(page.getByTestId("booking-status")).toContainText("ยืนยันแล้ว");

      await expect(page.getByRole("button", { name: "ยกเลิกนัด" })).toHaveCount(0);
      await expect(page.getByRole("link", { name: "เลื่อนนัด" })).toHaveCount(0);
      const cancelBlocked = page.getByTestId("cancel-blocked");
      const rescheduleBlocked = page.getByTestId("reschedule-blocked");
      await expect(cancelBlocked).toContainText("ยกเลิกไม่ได้");
      await expect(cancelBlocked).toContainText("3 ชั่วโมงก่อนเวลานัด");
      await expect(cancelBlocked).toContainText("ติดต่อร้าน");
      // ปุ่ม "โทรหาร้าน" ใช้เบอร์สมมติของร้านจาก seed (02-555-XXXX) ทั้งที่ยกเลิกและเลื่อนไม่ได้
      const call = page.getByRole("link", { name: "โทรหาร้าน" });
      await expect(call).toHaveCount(2);
      for (const link of await call.all()) {
        await expect(link).toHaveAttribute("href", `tel:${shop.phone.replaceAll("-", "")}`);
        await expect(link).toContainText(shop.phone);
      }
      await expect(rescheduleBlocked).toContainText("เลื่อนนัดไม่ได้");
      await expect(rescheduleBlocked).toContainText("3 ชั่วโมงก่อนเวลานัด");
      await expectNoSeriousAxeViolations(page);

      // เปิดหน้าเลื่อนนัดตรงๆ ก็ได้เหตุผลเดียวกัน ไม่ใช่หน้าเปล่า
      await page.goto(manageUrl(shop.slug, token) + "/reschedule");
      await expect(page.getByRole("heading", { level: 1, name: "เลื่อนนัด" })).toBeVisible();
      await expect(page.getByTestId("reschedule-blocked")).toContainText("3 ชั่วโมงก่อนเวลานัด");
      await expect(page.getByRole("button", { name: "ยืนยันเลื่อนนัด" })).toHaveCount(0);
      await expect(page.getByRole("link", { name: "โทรหาร้าน" })).toHaveAttribute(
        "href",
        `tel:${shop.phone.replaceAll("-", "")}`,
      );
      await expect(page.getByRole("link", { name: "กลับไปหน้าจัดการนัด" })).toBeVisible();
      await expectNoSeriousAxeViolations(page);

      // เรียก API ตรงๆ ก็ถูกปฏิเสธ (ไม่ใช่แค่ซ่อนปุ่ม) และนัดไม่เปลี่ยน
      const res = await page.request.post("/api/manage/cancel", {
        data: { tenantSlug: shop.slug, token },
      });
      expect(res.status()).toBe(409);
      expect(inspectBooking(token).booking.status).toBe("CONFIRMED");
    });
  }
});

test.describe("จัดการนัดของร้านอื่น", () => {
  test("คอร์ทวัน: เลื่อนนัดคอร์ตเดิมไปเวลาอื่นได้ และเลื่อนต่อได้จนครบ 2 ครั้ง แล้วเห็นเหตุผล", async ({
    page,
  }, testInfo) => {
    const p = projectIndex(testInfo);
    const { token } = createBookingInDb("court-one", "days:1");
    await page.goto(manageUrl("court-one", token));
    await expect(page.getByTestId("booking-detail")).toContainText("คอร์ต");

    for (const round of [1, 2]) {
      await page.getByRole("link", { name: "เลื่อนนัด" }).click();
      await pickDay(page, 6 + p + round);
      const time = await pickTime(page, round);
      await page.getByRole("button", { name: "ยืนยันเลื่อนนัด" }).click();
      await expect(page.getByTestId("done-banner")).toContainText("เลื่อนนัดเรียบร้อยแล้ว");
      await expect(page.getByTestId("done-banner")).toContainText(time);
      expect(inspectBooking(token).booking.rescheduleCount).toBe(round);
    }

    // เลื่อนครบ 2 ครั้ง: ไม่มีปุ่มเลื่อน มีเหตุผลบอกจำนวนครั้ง แต่ยังยกเลิกได้
    await expect(page.getByRole("link", { name: "เลื่อนนัด" })).toHaveCount(0);
    await expect(page.getByTestId("reschedule-blocked")).toContainText("เลื่อนนัดครบ 2 ครั้งแล้ว");
    await expect(page.getByRole("button", { name: "ยกเลิกนัด" })).toBeVisible();
    await expectNoSeriousAxeViolations(page);
  });

  test("ปุยฝ้าย: ยกเลิกนัดแล้วเห็นหน้ายกเลิกสำเร็จ และเปิดลิงก์เดิมซ้ำก็เห็นสถานะยกเลิก", async ({ page }) => {
    const { token } = createBookingInDb("puifai-pet", "days:1");
    await page.goto(manageUrl("puifai-pet", token));
    await page.getByRole("button", { name: "ยกเลิกนัด" }).click();
    await page.getByRole("button", { name: "ยืนยันยกเลิกนัด" }).click();
    await expect(page.getByTestId("done-banner")).toContainText("ยกเลิกนัดเรียบร้อยแล้ว");
    expect(inspectBooking(token).booking.status).toBe("CANCELLED");

    await page.goto(manageUrl("puifai-pet", token));
    await expect(page.getByTestId("done-banner")).toHaveCount(0);
    await expect(page.getByTestId("booking-status")).toContainText("ยกเลิก");
    // นัดที่ยกเลิกแล้ว: ซ่อนส่วน "เลื่อนหรือยกเลิกนัด" ทั้งหมด เหลือสถานะ สรุปนัด จองใหม่ กลับหน้าร้าน
    await expect(page.getByRole("heading", { name: "เลื่อนหรือยกเลิกนัด" })).toHaveCount(0);
    await expect(page.getByTestId("cancel-blocked")).toHaveCount(0);
    await expect(page.getByTestId("reschedule-blocked")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "ยกเลิกนัด" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "เลื่อนนัด" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "เพิ่มลงปฏิทิน" })).toHaveCount(0);
    await expect(page.getByTestId("booking-detail")).toBeVisible();
    await expect(page.getByRole("link", { name: "จองใหม่" })).toHaveAttribute(
      "href",
      "/puifai-pet/book",
    );
    await expect(page.getByRole("link", { name: "กลับหน้าร้าน" })).toHaveAttribute(
      "href",
      "/puifai-pet",
    );
    await expectNoSeriousAxeViolations(page);
  });

  test("ลิงก์ผิดหรือผิดร้านได้ 404 และไม่ให้ index", async ({ page }) => {
    const { token } = createBookingInDb("puifai-pet", "days:1");
    // หน้านี้ stream จึงได้ 200 (เหมือน notFound() ใต้ Suspense) ตรวจที่เนื้อหา: ไม่เห็นรายละเอียดนัดของร้านอื่น
    await page.goto(manageUrl("lawan-atelier", token));
    await expect(page.getByRole("heading", { level: 1, name: "ไม่พบร้านนี้" })).toBeVisible();
    await expect(page.getByTestId("booking-detail")).toHaveCount(0);
    await page.goto(manageUrl("puifai-pet", "x".repeat(43)));
    await expect(page.getByTestId("booking-detail")).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1, name: "ไม่พบร้านนี้" })).toBeVisible();
  });
});

test.describe("หมายเหตุและ PDPA ในฟอร์มจอง", () => {
  async function toContactStep(page: Page, p: number, dayOffset: number) {
    await page.goto("/puifai-pet/book");
    await page.getByRole("radio", { name: /ขนาด S/ }).check();
    await next(page);
    await page.getByRole("radio", { name: "คุณนุ่น" }).check();
    await next(page);
    await pickDay(page, dayOffset + p);
    await pickTime(page, 4);
    await next(page);
    await expectStep(page, "ข้อมูลผู้จอง");
  }

  test("หมายเหตุ: มีข้อความเตือนไม่ใส่ข้อมูลอ่อนไหว เกิน 300 ตัวอักษรเห็นข้อความไทยบอกวิธีแก้ และเก็บใน DB", async ({
    page,
  }, testInfo) => {
    await toContactStep(page, projectIndex(testInfo), 8);
    const note = page.getByLabel(/หมายเหตุ/);
    await expect(note).toBeVisible();
    await expect(page.getByText("ไม่ต้องระบุข้อมูลสุขภาพหรือข้อมูลส่วนตัวที่อ่อนไหว")).toBeVisible();
    await expect(page.getByTestId("note-counter")).toContainText("0/300");
    await expectNoSeriousAxeViolations(page);

    await fillContact(page, "คุณทดสอบ หมายเหตุ");
    await note.fill("ก".repeat(301));
    await expect(page.getByTestId("note-counter")).toContainText("301/300");
    await next(page);
    await expect(page.getByText(/หมายเหตุยาวเกิน 300 ตัวอักษร.*ลดอีก 1 ตัวอักษร/)).toBeVisible();
    await expect(note).toHaveAttribute("aria-invalid", "true");
    await expectStep(page, "ข้อมูลผู้จอง"); // ไม่ไปขั้นถัดไป
    await expectNoSeriousAxeViolations(page);

    await note.fill("ขอรอบเช้า น้องกลัวเสียงไดร์");
    await next(page);
    await expectStep(page, "ตรวจสอบและยืนยัน");
    await expect(page.getByTestId("booking-summary")).toContainText("ขอรอบเช้า น้องกลัวเสียงไดร์");
    await confirm(page);
    await expectBookingDone(page, "puifai-pet");
    await expect(page.getByTestId("booking-detail")).toContainText("ขอรอบเช้า");
    expect(inspectBooking(tokenFromUrl(page.url())).booking.customerNote).toBe(
      "ขอรอบเช้า น้องกลัวเสียงไดร์",
    );
  });

  test("PDPA: มีข้อความแจ้งใต้ฟอร์ม ลิงก์นโยบายเปิดแท็บใหม่ได้ และข้อมูลที่กรอกไม่หาย", async ({
    page,
    context,
  }, testInfo) => {
    await toContactStep(page, projectIndex(testInfo), 9);
    await fillContact(page, "คุณทดสอบ พีดีพีเอ");
    await page.getByLabel(/หมายเหตุ/).fill("ทดสอบ");

    const notice = page.getByTestId("pdpa-notice");
    await expect(notice).toContainText("ข้อมูลที่เก็บ");
    await expect(notice).toContainText("ใช้เพื่อ");
    await expect(notice).toContainText("เก็บไว้นาน");
    await expect(notice).toContainText("ติดต่อ");
    await expect(notice).toContainText("เว็บไซต์สาธิต");
    await expectNoSeriousAxeViolations(page);

    const link = notice.getByRole("link", { name: /นโยบายความเป็นส่วนตัว/ });
    await expect(link).toHaveAttribute("href", "/privacy");
    await expect(link).toHaveAttribute("target", "_blank");
    const [policy] = await Promise.all([context.waitForEvent("page"), link.click()]);
    await policy.waitForLoadState();
    await expect(policy).toHaveURL(/\/privacy$/);
    await expect(
      policy.getByRole("heading", { level: 1, name: "นโยบายความเป็นส่วนตัว" }),
    ).toBeVisible();
    await expect(policy.getByRole("note")).toHaveText("เว็บไซต์สาธิต · ข้อมูลทั้งหมดเป็นข้อมูลสมมติ");
    await expect(policy.locator("body")).toContainText("เว็บไซต์สาธิต");
    await expectNoSeriousAxeViolations(policy);
    await policy.close();

    // หน้าฟอร์มเดิมยังอยู่ ข้อมูลที่กรอกไม่หาย
    await expectStep(page, "ข้อมูลผู้จอง");
    await expect(page.getByLabel("ชื่อ-นามสกุล")).toHaveValue("คุณทดสอบ พีดีพีเอ");
    await expect(page.getByLabel(/หมายเหตุ/)).toHaveValue("ทดสอบ");
  });
});

/** กด Tab จนโฟกัสถึง `target` (ใช้ยืนยันว่าเข้าถึงด้วยคีย์บอร์ดได้จริงและลำดับ Tab สมเหตุสมผล) */
async function tabTo(page: Page, target: Locator, max = 120) {
  await expect(target.first()).toBeVisible();
  for (let i = 0; i < max; i++) {
    if (await target.first().evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error("กด Tab แล้วไม่ถึงองค์ประกอบที่ต้องการ");
}

test.describe("คีย์บอร์ด", () => {
  test("กรอกฟอร์มจองได้ครบทุกขั้นด้วยคีย์บอร์ดอย่างเดียว (ปุยฝ้าย)", async ({ page }, testInfo) => {
    // WebKit (iPhone 14) ข้ามปุ่มและ radio เมื่อกด Tab ตามค่าเริ่มต้นของ Safari จึงทดสอบ Tab บน Chromium
    test.skip(testInfo.project.name === "iPhone 14", "Safari/WebKit ไม่ focus ปุ่มด้วย Tab ตามค่าเริ่มต้น");
    const p = projectIndex(testInfo);
    await page.goto("/puifai-pet/book");
    await expectStep(page, "เลือกบริการ");

    // ขั้น 1: เลือกขนาด (Space เลือก radio) แล้ว Enter ที่ปุ่มถัดไป
    await tabTo(page, page.getByRole("radio", { name: /ขนาด S/ }));
    await page.keyboard.press("Space");
    await expect(page.getByRole("radio", { name: /ขนาด S/ })).toBeChecked();
    await tabTo(page, page.getByRole("button", { name: "ถัดไป" }));
    await page.keyboard.press("Enter");

    // ขั้น 2: ช่างกรูม "ไม่ระบุ"
    await expectStep(page, "เลือกช่างกรูม");
    await tabTo(page, page.getByRole("radio", { name: "ไม่ระบุช่างกรูม" }));
    await page.keyboard.press("Space");
    await expect(page.getByRole("radio", { name: "ไม่ระบุช่างกรูม" })).toBeChecked();
    await tabTo(page, page.getByRole("button", { name: "ถัดไป" }));
    await page.keyboard.press("Enter");

    // ขั้น 3: วัน-เวลา (ปุ่มวัน → ปุ่มเวลา) ด้วย Enter
    await expectStep(page, "เลือกวันและเวลา");
    const chip = page.getByTestId("day-chip").nth(10 + p);
    await tabTo(page, chip);
    await page.keyboard.press("Enter");
    await expect(chip).toHaveAttribute("aria-pressed", "true");
    const slot = page.getByRole("list", { name: "เวลาว่าง" }).getByRole("button").nth(6);
    await tabTo(page, slot);
    await page.keyboard.press("Enter");
    await expect(slot).toHaveAttribute("aria-pressed", "true");
    await tabTo(page, page.getByRole("button", { name: "ถัดไป" }));
    await page.keyboard.press("Enter");

    // ขั้น 4: ข้อมูลผู้จอง พิมพ์ด้วยคีย์บอร์ด (ชื่อ → เบอร์ → อีเมล → หมายเหตุ) และเห็นลิงก์ PDPA ในลำดับ Tab
    await expectStep(page, "ข้อมูลผู้จอง");
    await tabTo(page, page.getByLabel("ชื่อ-นามสกุล"));
    await page.keyboard.type("คุณทดสอบ คีย์บอร์ด");
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("เบอร์โทรศัพท์")).toBeFocused();
    await page.keyboard.type("0815550177");
    await page.keyboard.press("Tab");
    await expect(page.getByLabel(/อีเมล/)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByLabel(/หมายเหตุ/)).toBeFocused();
    await page.keyboard.type("พิมพ์ด้วยคีย์บอร์ด");
    await page.keyboard.press("Tab");
    await expect(
      page.getByTestId("pdpa-notice").getByRole("link", { name: /นโยบายความเป็นส่วนตัว/ }),
    ).toBeFocused();
    await tabTo(page, page.getByRole("button", { name: "ถัดไป" }));
    await page.keyboard.press("Enter");

    // ขั้น 5: ตรวจสอบและยืนยัน
    await expectStep(page, "ตรวจสอบและยืนยัน");
    await tabTo(page, page.getByRole("button", { name: "ยืนยันการจอง" }));
    await page.keyboard.press("Enter");
    await expectBookingDone(page, "puifai-pet");

    // หน้ายืนยันใช้คีย์บอร์ดได้: ลิงก์ปฏิทิน → ปุ่มผูก LINE → ลิงก์จัดการนัด
    await tabTo(page, page.getByRole("button", { name: "ผูก LINE (จำลอง)" }));
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("line-status")).toContainText("ผูก LINE แล้ว (จำลอง)");
  });
});

test.describe("หน้าร้านคอร์ต", () => {
  test("“เปิดถึง HH:MM” มาจากเวลาทำการของร้านในฐานข้อมูล (16:00–01:00 → เปิดถึง 01:00)", async ({
    page,
  }) => {
    await page.goto("/court-one");
    await expect(page.getByText(/คอร์ทวัน แบดมินตัน · เปิดถึง 01:00/)).toBeVisible();
  });
});
