import type { Page } from "@playwright/test";

import { expect } from "./fixtures";

export const OWNER_BUTTON = "เข้าใช้บัญชี Demo (เจ้าของร้าน)";
export const STAFF_BUTTON = "เข้าใช้บัญชี Demo (พนักงาน)";

/** เข้าสู่ระบบด้วยปุ่มบัญชี Demo (เหมือนที่ผู้ชมทดลองใช้) */
export async function loginDemo(page: Page, who: "owner" | "staff"): Promise<void> {
  await page.goto("/admin/login");
  await page.getByRole("button", { name: who === "owner" ? OWNER_BUTTON : STAFF_BUTTON }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("ภาพรวม");
}

/** สลับร้านด้วยตัวสลับร้าน (ผู้ใช้ Demo มี Membership ครบทั้งสามร้าน) */
export async function switchShop(page: Page, shopName: string): Promise<void> {
  const select = page.getByLabel("ร้านที่จัดการ");
  const value = await select.locator("option", { hasText: shopName }).first().getAttribute("value");
  expect(value, `ไม่พบร้าน ${shopName} ในตัวสลับร้าน`).toBeTruthy();
  await select.selectOption(value!);
  await page.getByRole("button", { name: "สลับร้าน" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(shopName);
}

/** มือถือ (< 768px) แสดงรายการ เดสก์ท็อปแสดงตาราง */
export function isMobileProject(name: string): boolean {
  return name !== "Desktop Chrome";
}
