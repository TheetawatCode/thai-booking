import { expect, test } from "./helpers/fixtures";

import {
  confirm,
  dayChips,
  expectBookingDone,
  expectNoSeriousAxeViolations,
  expectStep,
  fillContact,
  laneFor,
  next,
  pickDay,
  pickTime,
  timeButtons,
} from "./helpers/booking";

test.describe("จองร้านซาลอน LAWAN ATELIER", () => {
  test("เลือกสไตลิสต์เองจากหน้าร้านแล้วจองสำเร็จ (axe ผ่านทุกขั้น)", async ({ page }, testInfo) => {
    const lane = laneFor(testInfo, 0);
    await page.goto("/lawan-atelier");
    await page.getByRole("link", { name: /คุณพลอย/ }).click();

    await expect(page.getByRole("heading", { level: 1, name: /จองคิว/ })).toBeVisible();
    // มาจากการเลือกสไตลิสต์ จึงเริ่มที่การเลือกบริการ และข้ามขั้นเลือกสไตลิสต์
    await expectStep(page, "เลือกบริการ");
    await page.getByRole("radio", { name: /ทำสีบาลายาจ/ }).check();
    await expectNoSeriousAxeViolations(page);
    await next(page);

    await expectStep(page, "เลือกวันและเวลา");
    await pickDay(page, lane.dayIndex);
    const time = await pickTime(page, lane.slotIndex);
    await expect(page.getByTestId("booking-summary")).toContainText("คุณพลอย");
    await expect(page.getByTestId("booking-summary")).toContainText("4,500 บาท");
    await expect(page.getByTestId("booking-summary")).toContainText("180 นาที");
    await expectNoSeriousAxeViolations(page);
    await next(page);

    await expectStep(page, "ข้อมูลผู้จอง");
    await fillContact(page, "คุณทดสอบ ซาลอนหนึ่ง");
    await expectNoSeriousAxeViolations(page);
    await next(page);

    await expectStep(page, "ตรวจสอบและยืนยัน");
    await expect(page.getByTestId("booking-summary")).toContainText(time);
    await expect(page.getByTestId("booking-summary")).toContainText("คุณทดสอบ ซาลอนหนึ่ง");
    await expectNoSeriousAxeViolations(page);
    await confirm(page);

    await expectBookingDone(page, "lawan-atelier");
    await expect(page.getByTestId("booking-detail")).toContainText("ทำสีบาลายาจ");
    await expect(page.getByTestId("booking-detail")).toContainText("คุณพลอย");
    await expect(page.getByTestId("booking-detail")).toContainText("4,500 บาท");
    await expect(page.getByTestId("booking-detail")).toContainText("สไตลิสต์");
    await expect(page.getByTestId("booking-detail")).not.toContainText("ผู้ให้บริการ");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expectNoSeriousAxeViolations(page);
  });

  test("เลือก “ไม่ระบุสไตลิสต์” แล้วระบบจัดให้และจองสำเร็จ", async ({ page }, testInfo) => {
    const lane = laneFor(testInfo, 1);
    await page.goto("/lawan-atelier");
    await page.getByRole("link", { name: "จองเวลา" }).click();

    await expectStep(page, "เลือกบริการ");
    await page.getByRole("radio", { name: /ตัดผมสั้น/ }).check();
    await next(page);

    await expectStep(page, "เลือกสไตลิสต์");
    await page.getByRole("radio", { name: "ไม่ระบุสไตลิสต์" }).check();
    await next(page);

    await pickDay(page, lane.dayIndex);
    // ห่างจากเวลาของเทสต์แรก (ANY จัดคุณพลอยก่อนเมื่อว่างเท่ากัน)
    await pickTime(page, lane.slotIndex + 10);
    await next(page);
    await fillContact(page, "คุณทดสอบ ไม่ระบุ");
    await next(page);
    await confirm(page);

    await expectBookingDone(page, "lawan-atelier");
    await expect(page.getByTestId("booking-detail")).toContainText("ตัดผมสั้น");
    await expect(page.getByTestId("booking-detail")).toContainText(/คุณ(พลอย|แม็กซ์)/);
    await expect(page.getByTestId("booking-detail")).toContainText("1,200 บาท");
  });

  test("วันที่ร้านปิดแสดงสถานะว่าง พร้อมปุ่มไปวันว่างถัดไป", async ({ page }) => {
    await page.goto("/lawan-atelier/book");
    await page.getByRole("radio", { name: /ตัดผมสั้น/ }).check();
    await next(page);
    await page.getByRole("radio", { name: "ไม่ระบุสไตลิสต์" }).check();
    await next(page);

    // ร้านปิดวันจันทร์ ใน 14 วันต้องมีวันจันทร์อย่างน้อยหนึ่งวัน
    const closed = dayChips(page).and(page.locator('[data-closed="true"]'));
    await expect(closed.first()).toBeVisible();
    // วันที่ร้านปิดทั้งวันเขียนว่า "ปิด" แยกจาก "ไม่ว่าง" (เปิดแต่เต็ม)
    await expect(closed.first()).toContainText("ปิด");
    await expect(closed.first()).not.toContainText("ไม่ว่าง");
    await expect(closed.first()).toHaveAttribute("data-has-slots", "false");
    await closed.first().click();
    const closedDate = await closed.first().getAttribute("data-date");

    await expect(page.getByTestId("empty-day")).toContainText("ไม่มีเวลาว่างในวันนี้");
    await expectNoSeriousAxeViolations(page);
    await page.getByRole("button", { name: "ไปวันว่างถัดไป" }).click();

    await expect(page.getByTestId("empty-day")).toHaveCount(0);
    await expect(timeButtons(page).first()).toBeVisible();
    const selected = page.locator('[data-testid="day-chip"][aria-pressed="true"]');
    await expect(selected).not.toHaveAttribute("data-date", closedDate ?? "");
    await expect(selected).toHaveAttribute("data-has-slots", "true");
  });

  test("ฟอร์มผู้จอง: ช่องว่างหรือเบอร์ผิดแสดงข้อความไทยที่บอกวิธีแก้ และไม่ไปขั้นถัดไป", async ({
    page,
  }, testInfo) => {
    const lane = laneFor(testInfo, 2);
    await page.goto("/lawan-atelier/book");
    await page.getByRole("radio", { name: /โกนหนวด/ }).check();
    await next(page);
    await page.getByRole("radio", { name: "ไม่ระบุสไตลิสต์" }).check();
    await next(page);
    await pickDay(page, lane.dayIndex);
    await pickTime(page, lane.slotIndex);
    await next(page);

    await expectStep(page, "ข้อมูลผู้จอง");
    await next(page);
    await expect(page.getByText("กรุณากรอกชื่อ")).toBeVisible();
    await expect(page.getByText(/กรุณากรอกเบอร์โทรศัพท์/)).toBeVisible();
    await expect(page.getByLabel("ชื่อ-นามสกุล")).toHaveAttribute("aria-invalid", "true");
    await expectNoSeriousAxeViolations(page);

    await fillContact(page, "คุณทดสอบ ฟอร์ม", "123");
    await page.getByLabel(/อีเมล/).fill("not-an-email");
    await next(page);
    await expect(page.getByText(/เบอร์โทรต้องเป็นตัวเลข 9–10 หลัก/)).toBeVisible();
    await expect(page.getByText(/อีเมลไม่ถูกต้อง/)).toBeVisible();
    await expectStep(page, "ข้อมูลผู้จอง");

    await page.getByLabel("เบอร์โทรศัพท์").fill("081-555-0199");
    await page.getByLabel(/อีเมล/).fill("test@example.com");
    await next(page);
    await expectStep(page, "ตรวจสอบและยืนยัน");
  });
});

test.describe("จองคอร์ตแบดมินตัน (คอร์ทวัน)", () => {
  test("แตะตารางเลือกคอร์ต 2 ชั่วโมงแล้วจองสำเร็จ ราคา 360 บาท", async ({ page }, testInfo) => {
    const lane = laneFor(testInfo, 0);
    await page.goto("/court-one");
    await expect(page.getByRole("heading", { level: 1, name: "คืนนี้ว่างตรงไหน" })).toBeVisible();
    await pickDay(page, lane.dayIndex);

    // หาคอร์ต 2 ที่ว่างสองชั่วโมงติดกัน
    const cells = page.getByRole("button", { name: /^คอร์ต 2 เวลา \d\d:\d\d/ });
    await expect(cells.first()).toBeVisible();
    const states = await cells.evaluateAll((els) =>
      els.map((el) => ({
        label: el.getAttribute("aria-label") ?? "",
        free: !(el as HTMLButtonElement).disabled,
      })),
    );
    const at = states.findIndex((s, i) => s.free && states[i + 1]?.free);
    expect(at, "ต้องมีสองชั่วโมงติดกันที่คอร์ต 2 ว่าง").toBeGreaterThanOrEqual(0);
    await cells.nth(at).click();
    await expect(page.getByTestId("court-summary")).toContainText("1 ชั่วโมง · 180 บาท");
    await cells.nth(at + 1).click();
    await expect(page.getByTestId("court-summary")).toContainText("คอร์ต 2");
    await expect(page.getByTestId("court-summary")).toContainText("2 ชั่วโมง · 360 บาท");
    await expectNoSeriousAxeViolations(page);

    await page.getByRole("link", { name: "จองเลย" }).click();
    await expectStep(page, "ข้อมูลผู้จอง");
    await expect(page.getByTestId("booking-summary")).toContainText("คอร์ต 2");
    await expect(page.getByTestId("booking-summary")).toContainText("2 ชั่วโมง");
    await expect(page.getByTestId("booking-summary")).toContainText("360 บาท");
    await fillContact(page, "คุณทดสอบ คอร์ต");
    await next(page);
    await expectStep(page, "ตรวจสอบและยืนยัน");
    await confirm(page);

    await expectBookingDone(page, "court-one");
    await expect(page.getByTestId("booking-detail")).toContainText("2 ชั่วโมง");
    await expect(page.getByTestId("booking-detail")).toContainText("360 บาท");
    await expect(page.getByTestId("booking-detail")).toContainText("คอร์ต");
    await expect(page.getByTestId("booking-detail")).not.toContainText("ผู้ให้บริการ");
    await expectNoSeriousAxeViolations(page);
  });

  test("ปุ่มจองเลยกดไม่ได้จนกว่าจะเลือกช่อง และเลือกได้ไม่เกิน 3 ชั่วโมง", async ({ page }, testInfo) => {
    const lane = laneFor(testInfo, 1);
    await page.goto("/court-one");
    await pickDay(page, lane.dayIndex);
    await expect(page.getByRole("link", { name: "จองเลย" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "จองเลย" })).toBeDisabled();

    const cells = page.getByRole("button", { name: /^คอร์ต 3 เวลา \d\d:\d\d/ });
    const states = await cells.evaluateAll((els) =>
      els.map((el) => !(el as HTMLButtonElement).disabled),
    );
    const at = states.findIndex(
      (_, i) => states.slice(i, i + 4).length === 4 && states.slice(i, i + 4).every(Boolean),
    );
    expect(at, "ต้องมีสี่ชั่วโมงติดกันที่คอร์ต 3 ว่าง").toBeGreaterThanOrEqual(0);
    for (const k of [0, 1, 2, 3]) await cells.nth(at + k).click();
    // ช่องที่ 4 ไม่ถูกเพิ่ม: ยังเป็น 3 ชั่วโมงเท่าเดิม
    await expect(page.getByTestId("court-summary")).toContainText("3 ชั่วโมง · 540 บาท");
  });
});

test.describe("จองกรูมมิ่ง (ปุยฝ้าย)", () => {
  test("เลือกขนาด L จากหน้าร้านแล้วเห็นราคา 900 บาท 120 นาที และจองสำเร็จ", async ({ page }, testInfo) => {
    const lane = laneFor(testInfo, 0);
    await page.goto("/puifai-pet");
    await expect(page.getByRole("heading", { level: 2, name: "น้องตัวประมาณไหน?" })).toBeVisible();

    const sizeL = page.getByRole("radio", { name: /ขนาด L/ });
    await sizeL.check();
    await expect(page.getByTestId("size-summary")).toContainText("900 บาท");
    await expect(page.getByTestId("size-summary")).toContainText("120 นาที");
    await expectNoSeriousAxeViolations(page);
    await page.getByRole("link", { name: /เลือกเวลาสำหรับน้องตัวใหญ่/ }).click();

    // ขนาดถูกเลือกมาแล้ว: ข้ามขั้นบริการ ไปขั้นเลือกช่างกรูม
    await expectStep(page, "เลือกช่างกรูม");
    await page.getByRole("radio", { name: "ไม่ระบุช่างกรูม" }).check();
    await next(page);
    await pickDay(page, lane.dayIndex);
    await pickTime(page, lane.slotIndex);
    await expect(page.getByTestId("booking-summary")).toContainText("900 บาท");
    await expect(page.getByTestId("booking-summary")).toContainText("120 นาที");
    await next(page);
    await fillContact(page, "คุณทดสอบ กรูมมิ่ง");
    await next(page);
    await confirm(page);

    await expectBookingDone(page, "puifai-pet");
    await expect(page.getByTestId("booking-detail")).toContainText("ขนาด L");
    await expect(page.getByTestId("booking-detail")).toContainText("900 บาท");
    await expect(page.getByTestId("booking-detail")).toContainText("120 นาที");
    await expect(page.getByTestId("booking-detail")).toContainText("ช่างกรูม");
    await expect(page.getByTestId("booking-detail")).not.toContainText("ผู้ให้บริการ");
    await expect(page.locator("body")).not.toContainText("ไซส์");
    await expectNoSeriousAxeViolations(page);
  });
});

test.describe("state ของหน้าจอง", () => {
  async function toTimeStep(page: import("@playwright/test").Page) {
    await page.goto("/puifai-pet/book");
    await page.getByRole("radio", { name: /ขนาด S/ }).check();
    await next(page);
    await page.getByRole("radio", { name: "ไม่ระบุช่างกรูม" }).check();
  }

  test("ระหว่างโหลดเวลาว่างเห็นโครง (skeleton) แล้วจึงเห็นเวลา", async ({ page }) => {
    await page.route("**/api/availability?*", async (route) => {
      await new Promise((r) => setTimeout(r, 1200));
      await route.continue();
    });
    await toTimeStep(page);
    await next(page);
    await expect(page.getByRole("status").filter({ hasText: "กำลังโหลดเวลาว่าง" })).toBeVisible();
    await expect(timeButtons(page).first()).toBeVisible();
  });

  test("เครือข่ายล่มแสดงข้อความไทยพร้อมปุ่มลองอีกครั้ง และลองใหม่แล้วใช้ได้", async ({ page }) => {
    await page.route("**/api/availability?*", (route) => route.abort("failed"));
    await toTimeStep(page);
    await next(page);
    const alert = page.getByRole("alert").filter({ hasText: "โหลดเวลาว่างไม่สำเร็จ" });
    await expect(alert).toBeVisible();
    await expect(alert).toContainText("ตรวจสอบอินเทอร์เน็ต");
    await expectNoSeriousAxeViolations(page);

    await page.unroute("**/api/availability?*");
    await page.getByRole("button", { name: "ลองอีกครั้ง" }).click();
    await expect(timeButtons(page).first()).toBeVisible();
    await expect(alert).toHaveCount(0);
  });

  test("ส่งคำขอจองไม่สำเร็จเพราะเครือข่าย ข้อมูลที่กรอกไม่หายและกดลองใหม่ได้", async ({ page }, testInfo) => {
    const lane = laneFor(testInfo, 3);
    await toTimeStep(page);
    await next(page);
    await pickDay(page, lane.dayIndex);
    await pickTime(page, lane.slotIndex);
    await next(page);
    await fillContact(page, "คุณทดสอบ เครือข่าย");
    await next(page);

    await page.route("**/api/bookings", (route) => route.abort("failed"));
    await confirm(page);
    await expect(page.getByRole("alert").filter({ hasText: "จองไม่สำเร็จ" })).toBeVisible();
    await expect(page.getByTestId("booking-summary")).toContainText("คุณทดสอบ เครือข่าย");

    await page.unroute("**/api/bookings");
    await confirm(page);
    await expectBookingDone(page, "puifai-pet");
  });
});

test.describe("SLOT_TAKEN: ช่วงเวลาเพิ่งถูกจองไประหว่างกรอกฟอร์ม", () => {
  async function reachReview(
    page: import("@playwright/test").Page,
    lane: { dayIndex: number },
    name: string,
  ) {
    await page.goto("/puifai-pet/book");
    await page.getByRole("radio", { name: /ขนาด S/ }).check();
    await next(page);
    await page.getByRole("radio", { name: "คุณบิว" }).check();
    await next(page);
    const date = await pickDay(page, lane.dayIndex);
    // ทั้งสองหน้าจองช่วงแรกของวันเดียวกัน (วันนี้ของแต่ละโปรเจกต์ไม่ซ้ำกับโปรเจกต์อื่น)
    const time = await pickTime(page, 0);
    await next(page);
    await fillContact(page, name);
    await next(page);
    await expectStep(page, "ตรวจสอบและยืนยัน");
    return { date, time };
  }

  test("แสดงเวลาว่างใกล้เคียง 3 ช่วง ข้อมูลที่กรอกไม่หาย และจองช่วงใหม่ต่อได้", async ({
    page,
    context,
  }, testInfo) => {
    const lane = laneFor(testInfo, 2);
    const first = await reachReview(page, lane, "คุณทดสอบ คนที่หนึ่ง");

    // อีกคนจองช่วงเดียวกันตัดหน้า
    const other = await context.newPage();
    const second = await reachReview(other, lane, "คุณทดสอบ คนที่สอง");
    expect(second).toEqual(first);
    await confirm(other);
    await expectBookingDone(other, "puifai-pet");
    await other.close();

    await confirm(page);
    const taken = page.getByRole("alert").filter({ hasText: "ช่วงเวลานี้เพิ่งถูกจองไป" });
    await expect(taken).toBeVisible();
    await expectNoSeriousAxeViolations(page);
    const alternatives = page.getByTestId("alternatives").getByRole("button");
    await expect(alternatives).toHaveCount(3);

    // ข้อมูลที่กรอกยังอยู่ครบ แต่เวลาเดิมใช้ไม่ได้แล้ว: สรุปบอกให้เลือกเวลาใหม่และกดยืนยันไม่ได้
    await expect(page.getByTestId("booking-summary")).toContainText("คุณทดสอบ คนที่หนึ่ง");
    await expect(page.getByTestId("booking-summary")).toContainText("เลือกเวลาใหม่");
    await expect(page.getByTestId("booking-summary")).not.toContainText(/\d\d:\d\d–\d\d:\d\d/);
    await expect(page.getByRole("button", { name: "ยืนยันการจอง" })).toBeDisabled();
    await page.getByRole("button", { name: "ย้อนกลับ" }).click();
    await expect(page.getByLabel("ชื่อ-นามสกุล")).toHaveValue("คุณทดสอบ คนที่หนึ่ง");
    await expect(page.getByLabel("เบอร์โทรศัพท์")).toHaveValue("081-555-0123");
    await next(page);

    // เลือกเวลาใกล้เคียงแล้วยืนยันได้โดยไม่ต้องกรอกใหม่
    await confirm(page);
    await expect(taken).toBeVisible();
    const summary = page.getByTestId("booking-summary");
    const before = (await summary.textContent()) ?? "";
    await alternatives.first().click();
    await expect(taken).toHaveCount(0);
    await expect(summary).toContainText("คุณทดสอบ คนที่หนึ่ง");
    await expect(summary).not.toContainText("เลือกเวลาใหม่");
    await expect(summary).not.toHaveText(before);
    await expect(page.getByRole("button", { name: "ยืนยันการจอง" })).toBeEnabled();
    await confirm(page);
    await expectBookingDone(page, "puifai-pet");
  });
});
