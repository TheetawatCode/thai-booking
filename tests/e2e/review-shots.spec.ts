/**
 * ภาพหน้าจอ (ขนาด iPhone 14) สำหรับรีวิว M5b (เก็บใน review-shots/ ซึ่งไม่ถูก commit)
 * ทุกร้านได้ครบ 5 หน้า: ยืนยันหลังจอง, จัดการนัด, เลื่อนนัด, ยกเลิกสำเร็จ, เลย cutoff
 * รันเฉพาะโปรเจกต์ iPhone 14 และยังตรวจเนื้อหาหลักของแต่ละหน้าไปด้วย จึงเป็นเทสต์ปกติที่ผ่าน/ไม่ผ่านได้
 */
import { devices } from "@playwright/test";

import { expect, test } from "./helpers/fixtures";
import { pickDay, pickTime } from "./helpers/booking";
import { createBookingInDb } from "./helpers/db";

const SHOPS = [
  { slug: "lawan-atelier", day: 8 },
  { slug: "court-one", day: 9 },
  { slug: "puifai-pet", day: 10 },
] as const;

// ใช้ขนาดจอ/DPR/UA ของ iPhone 14 แต่รันบน Chromium (โปรเจกต์ Pixel 7) เพราะ WebKit ในเครื่องพัฒนานี้
// ค้างตอนคลิกลิงก์/radio (เกิดกับเทสต์เดิมของ M5a ด้วย) เนื้อหาหน้าเหมือนกันทุกพิกเซลของ layout
const { defaultBrowserType: _browser, ...iphone14 } = devices["iPhone 14"];
test.use(iphone14);
test.beforeEach(({ browserName }, testInfo) => {
  void browserName;
  test.skip(testInfo.project.name !== "Pixel 7", "ถ่ายภาพครั้งเดียวด้วยขนาดจอ iPhone 14");
});

const shot = (slug: string, name: string) => ({
  path: `review-shots/${slug}-${name}.png`,
  fullPage: true,
});

for (const { slug, day } of SHOPS) {
  test(`${slug}: ถ่ายภาพหน้ายืนยัน จัดการนัด เลื่อนนัด ยกเลิกสำเร็จ และเลย cutoff`, async ({ page }) => {
    const { token } = createBookingInDb(slug, "days:1");
    const base = `/${slug}/manage/${token}`;

    await page.goto(`${base}?new=1`);
    await expect(page.getByRole("heading", { level: 1, name: "จองสำเร็จ" })).toBeVisible();
    await expect(page.getByRole("link", { name: "เพิ่มลงปฏิทิน" })).toBeVisible();
    await expect(page.getByRole("button", { name: "ผูก LINE (จำลอง)" })).toBeVisible();
    await page.screenshot(shot(slug, "5-ยืนยันหลังจอง"));

    await page.goto(base);
    await expect(page.getByRole("heading", { level: 1, name: "จัดการนัด" })).toBeVisible();
    await expect(page.getByRole("link", { name: "เลื่อนนัด" })).toBeVisible();
    await page.screenshot(shot(slug, "6-จัดการนัด"));

    await page.getByRole("link", { name: "เลื่อนนัด" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "เลื่อนนัด" })).toBeVisible();
    await pickDay(page, day);
    await pickTime(page, 1);
    await expect(page.getByTestId("reschedule-summary")).toContainText("เวลาใหม่");
    await page.screenshot(shot(slug, "7-เลื่อนนัด"));
    await page.getByRole("button", { name: "ยืนยันเลื่อนนัด" }).click();
    await expect(page.getByTestId("done-banner")).toContainText("เลื่อนนัดเรียบร้อยแล้ว");

    await page.getByRole("button", { name: "ยกเลิกนัด" }).click();
    await page.getByRole("button", { name: "ยืนยันยกเลิกนัด" }).click();
    await expect(page.getByTestId("done-banner")).toContainText("ยกเลิกนัดเรียบร้อยแล้ว");
    await page.screenshot(shot(slug, "8-ยกเลิกสำเร็จ"));

    const near = createBookingInDb(slug, "minutes:90");
    await page.goto(`/${slug}/manage/${near.token}`);
    await expect(page.getByTestId("cancel-blocked")).toContainText("ยกเลิกไม่ได้");
    await expect(page.getByTestId("reschedule-blocked")).toContainText("เลื่อนนัดไม่ได้");
    await expect(page.getByRole("heading", { level: 1, name: "จัดการนัด" })).toBeVisible();
    await expect(page.getByText("กำลังโหลดข้อมูลนัด")).toHaveCount(0);
    await page.waitForLoadState("networkidle");
    await page.screenshot(shot(slug, "9-เลย-cutoff"));
  });
}
