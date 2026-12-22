/**
 * ภาพหน้าจอรีวิว M6a: หลังบ้านบนเดสก์ท็อป 1440 และ iPhone 14 (เก็บใน review-shots/admin-* ซึ่งไม่ถูก commit)
 * ถ่ายครั้งเดียวจากโปรเจกต์ Pixel 7 โดยสร้าง context เองตามขนาดจอ (iPhone 14 รันบน Chromium
 * เพราะ WebKit ในเครื่องพัฒนานี้ค้างตอนคลิก เกิดกับเทสต์เดิมของ M5a/M5b ด้วย) และตรวจเนื้อหาหลักของทุกหน้า
 * ควรรันกับ production build (pnpm build && pnpm start -p 3100)
 */
import { devices } from "@playwright/test";

import { expect, test } from "./helpers/fixtures";
import { OWNER_BUTTON, switchShop } from "./helpers/admin";
import { createBookingInDb, dispatchMockJobs, failEmailJob } from "./helpers/db";

const { defaultBrowserType: _browser, ...iphone14 } = devices["iPhone 14"];

const SCREENS = [
  { key: "desktop", options: { viewport: { width: 1440, height: 900 } } },
  { key: "iphone14", options: iphone14 },
] as const;

for (const { key, options } of SCREENS) {
  test(`ถ่ายภาพหลังบ้าน (${key})`, async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "Pixel 7", "ถ่ายภาพครั้งเดียวจากโปรเจกต์ Pixel 7");
    const lawanDay = createBookingInDb("lawan-atelier", "days:1");
    const pending = createBookingInDb("lawan-atelier", "days:1", "PENDING");
    failEmailJob(lawanDay.token);

    const context = await browser.newContext({
      ...options,
      baseURL: testInfo.project.use.baseURL,
      extraHTTPHeaders: {
        "x-forwarded-for": `10.9.${key === "desktop" ? 1 : 2}.${testInfo.workerIndex + 1}`,
      },
    });
    const page = await context.newPage();
    const shot = (name: string) =>
      page.screenshot({ path: `review-shots/admin-${key}-${name}.png`, fullPage: true });

    await page.goto("/admin/login");
    await expect(page.getByRole("button", { name: OWNER_BUTTON })).toBeVisible();
    await shot("1-login");

    await page.getByRole("button", { name: OWNER_BUTTON }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("ภาพรวม");
    await switchShop(page, "LAWAN ATELIER");
    await shot("2-ภาพรวม");

    const tomorrow = new Date(Date.now() + 24 * 3600 * 1000).toLocaleDateString("sv-SE", {
      timeZone: "Asia/Bangkok",
    });
    await page.goto(`/admin/calendar?date=${tomorrow}&view=day`);
    await expect(page.locator("[data-booking-id]").filter({ visible: true }).first()).toBeVisible();
    await shot("3-ปฏิทินรายวัน");

    await page.goto(`/admin/calendar?date=${tomorrow}&view=week`);
    await expect(page.getByRole("heading", { level: 1, name: "ปฏิทิน" })).toBeVisible();
    await shot("4-ปฏิทินรายสัปดาห์");

    await page.goto(`/admin/bookings/${lawanDay.bookingId}`);
    await expect(page.getByTestId("booking-contact")).toBeVisible();
    await expect(page.getByTestId("booking-history")).toBeVisible();
    await shot("5-รายละเอียดนัด");

    await page.goto("/admin/bookings/new");
    await expect(page.getByRole("heading", { level: 1, name: "สร้างนัดแทนลูกค้า" })).toBeVisible();
    await page.getByRole("radio", { name: /ทรีตเมนต์/ }).check();
    await page.getByRole("radio", { name: "คุณจูน" }).check();
    await expect(
      page.getByRole("list", { name: "เวลาว่าง" }).getByRole("button").first(),
    ).toBeVisible();
    await shot("6-สร้างนัด-walk-in");

    // ยืนยันนัดที่รอยืนยันเพื่อให้มีงานแจ้งเตือน แล้วส่งแบบ mock ให้ข้อความขึ้นในกล่องข้อความ
    await page.goto(`/admin/bookings/${pending.bookingId}`);
    await page.getByRole("button", { name: "ยืนยันนัด" }).click();
    await expect(page.getByTestId("action-result")).toBeVisible();
    dispatchMockJobs();

    await page.goto("/admin/inbox");
    await expect(page.getByTestId("inbox-message").first()).toBeVisible();
    await expect(page.getByTestId("failed-job").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    await shot("7-กล่องข้อความ");

    await context.close();
  });
}
