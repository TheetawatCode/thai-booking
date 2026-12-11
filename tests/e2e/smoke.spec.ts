import { expect, test } from "@playwright/test";

test("เปิดหน้าแรกได้และเห็นป้ายเว็บไซต์สาธิต", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/thai-booking/);
  await expect(page.getByRole("heading", { level: 1, name: "thai-booking" })).toBeVisible();
  await expect(page.getByRole("note")).toHaveText("เว็บไซต์สาธิต · ข้อมูลทั้งหมดเป็นข้อมูลสมมติ");
});
