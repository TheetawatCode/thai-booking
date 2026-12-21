import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, type TestInfo } from "@playwright/test";

/** ทุกโปรเจกต์ (Pixel 7 / iPhone 14 / Desktop) รันขนานกันบนร้านเดียวกัน จึงแยกวันและช่วงเวลาที่จองต่อโปรเจกต์ */
const PROJECT_INDEX: Record<string, number> = { "Pixel 7": 0, "iPhone 14": 1, "Desktop Chrome": 2 };

export interface Lane {
  /** ลำดับวันในแถบวัน (0 = วันนี้) ต้องห่างกันต่อ (โปรเจกต์ × เทสต์) */
  dayIndex: number;
  /** ลำดับของเวลาว่างในวันนั้น */
  slotIndex: number;
}

export function projectIndex(testInfo: TestInfo): number {
  return PROJECT_INDEX[testInfo.project.name] ?? 0;
}

export function laneFor(testInfo: TestInfo, testNo: number): Lane {
  const project = PROJECT_INDEX[testInfo.project.name] ?? 0;
  return { dayIndex: 2 + project * 4 + testNo, slotIndex: project * 3 + testNo };
}

export async function expectNoSeriousAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  const serious = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(
    serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
  ).toEqual([]);
}

export const dayChips = (page: Page) => page.getByTestId("day-chip");

/** เลือกวันที่ตำแหน่ง `index` ในแถบวัน ถ้าวันนั้นไม่มีเวลาว่าง (ร้านปิด) ขยับไปวันถัดไปที่มี */
export async function pickDay(page: Page, index: number): Promise<string> {
  const chips = dayChips(page);
  await expect(chips.first()).toBeVisible();
  const flags = await chips.evaluateAll((els) =>
    els.map((el) => ({
      date: el.getAttribute("data-date") ?? "",
      free: el.getAttribute("data-has-slots") === "true",
    })),
  );
  const pick = flags.findIndex((f, i) => i >= index && f.free);
  expect(pick, "ต้องมีวันที่มีเวลาว่างในแถบ 14 วัน").toBeGreaterThanOrEqual(0);
  await chips.nth(pick).click();
  await expect(chips.nth(pick)).toHaveAttribute("aria-pressed", "true");
  return flags[pick]!.date;
}

export const timeButtons = (page: Page) =>
  page.getByRole("list", { name: "เวลาว่าง" }).getByRole("button");

/** เลือกเวลาลำดับที่ `index` ของวัน (ถ้ามีไม่พอใช้ตัวสุดท้าย) คืนข้อความเวลา เช่น "14:30" */
export async function pickTime(page: Page, index: number): Promise<string> {
  const buttons = timeButtons(page);
  await expect(buttons.first()).toBeVisible();
  const count = await buttons.count();
  const target = buttons.nth(Math.min(index, count - 1));
  const label = (await target.textContent())?.trim() ?? "";
  await target.click();
  await expect(target).toHaveAttribute("aria-pressed", "true");
  return label;
}

export async function next(page: Page) {
  await page.getByRole("button", { name: "ถัดไป" }).click();
}

export async function expectStep(page: Page, heading: string | RegExp) {
  await expect(page.getByRole("heading", { level: 2, name: heading })).toBeVisible();
}

export async function fillContact(page: Page, name: string, phone = "081-555-0123") {
  await page.getByLabel("ชื่อ-นามสกุล").fill(name);
  await page.getByLabel("เบอร์โทรศัพท์").fill(phone);
}

export async function confirm(page: Page) {
  await page.getByRole("button", { name: "ยืนยันการจอง" }).click();
}

export async function expectBookingDone(page: Page, shopSlug: string) {
  // หลังจองเสร็จไปหน้ายืนยันเต็ม (/manage/{token}?new=1) ซึ่งเป็นหน้าเดียวกับหน้าจัดการนัด
  await expect(page).toHaveURL(new RegExp(`/${shopSlug}/manage/[A-Za-z0-9_-]{43}(\\?new=1)?$`));
  await expect(page.getByRole("heading", { level: 1, name: "จองสำเร็จ" })).toBeVisible();
  await expect(page.getByTestId("booking-status")).toContainText("ยืนยันแล้ว");
}

export function field(page: Page, label: string): Locator {
  return page.getByLabel(label);
}
