/**
 * M6a: หลังบ้าน (Auth.js, ปฏิทิน, รายละเอียดนัด, สร้างนัดแทนลูกค้า, กล่องข้อความ)
 * ใช้บัญชี Demo ผ่านปุ่มบนหน้า login ข้อมูลที่เทสต์สร้างใช้ชื่อ “คุณทดสอบ …” และถูกล้างทุกรอบ
 * ทุกหน้าใหม่ตรวจ axe (ไม่มี violation ระดับ serious/critical)
 */
import { expect, test } from "./helpers/fixtures";
import { isMobileProject, loginDemo, switchShop } from "./helpers/admin";
import {
  confirm,
  expectBookingDone,
  expectNoSeriousAxeViolations,
  fillContact,
  next,
  pickDay,
  pickTime,
  projectIndex,
} from "./helpers/booking";
import { createBookingInDb, dispatchMockJobs, failEmailJob, inspectBooking } from "./helpers/db";

const LAWAN = "LAWAN ATELIER";
const COURT = "คอร์ทวัน แบดมินตัน";

test.describe("เข้าสู่ระบบ", () => {
  test("หน้า login มีปุ่ม Demo ทั้งสองบทบาท รหัสผ่านผิดแสดงข้อความภาษาไทย และเข้าไม่ได้ถ้าไม่ล็อกอิน", async ({
    page,
  }) => {
    await page.goto("/admin/calendar");
    await expect(page).toHaveURL(/\/admin\/login/);
    await expect(page.getByRole("heading", { level: 1, name: "เข้าสู่ระบบหลังบ้าน" })).toBeVisible();
    await expect(page.getByRole("button", { name: "เข้าใช้บัญชี Demo (เจ้าของร้าน)" })).toBeVisible();
    await expect(page.getByRole("button", { name: "เข้าใช้บัญชี Demo (พนักงาน)" })).toBeVisible();
    await expect(page.getByText("เว็บไซต์สาธิต · ข้อมูลทั้งหมดเป็นข้อมูลสมมติ")).toBeVisible();
    await expectNoSeriousAxeViolations(page);

    await page.getByLabel("อีเมล").fill("owner@demo.thai-booking.test");
    await page.getByLabel("รหัสผ่าน").fill("รหัสผ่านที่ไม่ถูก");
    await page.getByRole("button", { name: "เข้าสู่ระบบ", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" })).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/login/);
  });

  test("ผู้ใช้ Demo (เจ้าของร้าน) เข้าได้ เห็นตัวสลับร้านครบสามร้าน และออกจากระบบได้", async ({ page }) => {
    await loginDemo(page, "owner");
    const options = page.getByLabel("ร้านที่จัดการ").locator("option");
    await expect(options).toHaveCount(3);
    await expect(options.filter({ hasText: "เจ้าของร้าน" })).toHaveCount(3);
    await expectNoSeriousAxeViolations(page);
    // ปุ่มออกจากระบบมีทั้งแถบข้าง (เดสก์ท็อป) และหัวหน้า (มือถือ) เหลือเพียงอันเดียวที่มองเห็น
    await page.getByRole("button", { name: "ออกจากระบบ" }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/admin\/login/);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login/);
  });

  test("ผู้ใช้ Demo (พนักงาน) มีบทบาทพนักงานในทุกร้าน", async ({ page }) => {
    await loginDemo(page, "staff");
    await expect(
      page.getByLabel("ร้านที่จัดการ").locator("option").filter({ hasText: "พนักงาน" }),
    ).toHaveCount(3);
  });
});

test.describe("นัดของลูกค้าขึ้นในหลังบ้าน", () => {
  test("ลูกค้าจองแล้วนัดขึ้นในปฏิทินหลังบ้าน (มือถือเป็นรายการ เดสก์ท็อปเป็นตาราง) เปิดดูรายละเอียดและหมายเหตุได้", async ({
    page,
  }, testInfo) => {
    const p = projectIndex(testInfo);
    const name = `คุณทดสอบ ปฏิทิน ${p}`;
    await page.goto("/lawan-atelier/book");
    await page.getByRole("radio", { name: /ทรีตเมนต์/ }).check();
    await next(page);
    await page.getByRole("radio", { name: "คุณแม็กซ์" }).check();
    await next(page);
    const date = await pickDay(page, 8 + p);
    await pickTime(page, 0);
    await next(page);
    await fillContact(page, name);
    await page.getByLabel(/อีเมล/).fill("test@example.com");
    await page.getByLabel(/หมายเหตุ/).fill("ขอที่นั่งริมหน้าต่าง");
    await next(page);
    await confirm(page);
    await expectBookingDone(page, "lawan-atelier");

    await loginDemo(page, "owner");
    await switchShop(page, LAWAN);
    await page.goto(`/admin/calendar?date=${date}&view=day`);
    await expect(page.getByRole("heading", { level: 1, name: "ปฏิทิน" })).toBeVisible();
    const mobile = isMobileProject(testInfo.project.name);
    if (mobile) {
      await expect(page.getByTestId("calendar-agenda")).toBeVisible();
      await expect(page.getByTestId("calendar-grid")).toBeHidden();
    } else {
      await expect(page.getByTestId("calendar-grid")).toBeVisible();
      await expect(page.getByTestId("calendar-agenda")).toBeHidden();
    }
    const entry = page
      .locator("[data-booking-id]")
      .filter({ visible: true })
      .filter({ hasText: name });
    await expect(entry).toBeVisible();
    // ทุกนัดมีสถานะทั้งไอคอนและคำกำกับ
    await expect(entry).toContainText("ยืนยันแล้ว");
    await expect(entry.locator("svg")).not.toHaveCount(0);
    await expectNoSeriousAxeViolations(page);

    await entry.click();
    await expect(page.getByRole("heading", { level: 1, name: "ทรีตเมนต์" })).toBeVisible();
    await expect(page.getByTestId("booking-contact")).toContainText(name);
    await expect(page.getByTestId("booking-contact")).toContainText("081-555-0123");
    await expect(page.getByTestId("booking-note")).toContainText("ขอที่นั่งริมหน้าต่าง");
    await expect(page.getByTestId("booking-history")).toContainText("สร้างนัด (ยืนยันแล้ว)");
    await expect(page.getByTestId("booking-history")).toContainText("โดยลูกค้า");
    await expectNoSeriousAxeViolations(page);

    // รายสัปดาห์: เลือกผู้ให้บริการแล้วเห็นนัดเดิม (มือถือเป็นรายการ)
    await page.goto(`/admin/calendar?date=${date}&view=week`);
    await page.getByRole("link", { name: "คุณแม็กซ์" }).click();
    await expect(
      page.locator("[data-booking-id]").filter({ visible: true }).filter({ hasText: name }),
    ).toBeVisible();
    await expectNoSeriousAxeViolations(page);
  });
});

test.describe("เปลี่ยนสถานะ", () => {
  test("OWNER กดยืนยันนัด PENDING แล้วนัดเป็นยืนยันแล้ว ลูกค้าได้งานแจ้งเตือน 'ยืนยันแล้ว' และข้อความขึ้นในกล่องข้อความ", async ({
    page,
  }) => {
    const { token, bookingId } = createBookingInDb("lawan-atelier", "days:1", "PENDING");
    expect(inspectBooking(token).booking.status).toBe("PENDING");

    await loginDemo(page, "owner");
    await switchShop(page, LAWAN);
    await page.goto(`/admin/bookings/${bookingId}`);
    await expect(page.getByTestId("booking-status")).toContainText("รอยืนยัน");
    // ยังไม่ถึงเวลานัด: เสร็จสิ้น/ไม่มาตามนัดกดไม่ได้ และบอกเหตุผลเป็นข้อความ
    await expect(page.getByRole("button", { name: "เสร็จสิ้น" })).toHaveCount(0);
    await page.getByRole("button", { name: "ยืนยันนัด" }).click();
    await expect(page.getByTestId("action-result")).toContainText("บันทึกการเปลี่ยนสถานะแล้ว");
    await expect(page.getByTestId("booking-status")).toContainText("ยืนยันแล้ว");
    await expect(page.getByTestId("booking-history")).toContainText("รอยืนยัน → ยืนยันแล้ว");
    await expectNoSeriousAxeViolations(page);

    const after = inspectBooking(token);
    expect(after.booking.status).toBe("CONFIRMED");
    expect(after.jobs.some((j) => j.template === "CONFIRMED" && j.channel === "EMAIL")).toBe(true);

    // ระบบ "ส่ง" ในโหมด mock แล้วข้อความขึ้นในกล่องข้อความของร้านนี้
    dispatchMockJobs();
    await page.goto("/admin/inbox");
    await expect(page.getByRole("heading", { level: 1, name: "กล่องข้อความจำลอง" })).toBeVisible();
    await expect(
      page.getByTestId("inbox-message").filter({ hasText: "ร้านยืนยันนัดแล้ว" }).first(),
    ).toBeVisible();
    await expectNoSeriousAxeViolations(page);
  });

  test("ยกเลิกนัดต้องกดยืนยันอีกครั้ง และนัดที่ยกเลิกแล้วเปลี่ยนสถานะต่อไม่ได้", async ({ page }) => {
    const { bookingId } = createBookingInDb("lawan-atelier", "days:2");
    await loginDemo(page, "staff");
    await switchShop(page, LAWAN);
    await page.goto(`/admin/bookings/${bookingId}`);
    await page.getByRole("button", { name: "ยกเลิกนัด" }).click();
    await page.getByRole("button", { name: "ไม่ยกเลิก" }).click();
    await expect(page.getByRole("button", { name: "ยกเลิกนัด" })).toBeVisible();
    await page.getByRole("button", { name: "ยกเลิกนัด" }).click();
    await page.getByRole("button", { name: "ยืนยันยกเลิกนัด" }).click();
    await expect(page.getByTestId("booking-status")).toContainText("ยกเลิก");
    await expect(page.getByTestId("no-actions")).toBeVisible();
    await expect(page.getByTestId("reschedule-blocked")).toBeVisible();
  });
});

test.describe("สร้างนัดแทนลูกค้า", () => {
  test("STAFF สร้างนัด walk-in ได้ นัดยืนยันทันทีและขึ้นในปฏิทิน", async ({ page }, testInfo) => {
    const p = projectIndex(testInfo);
    const name = `คุณทดสอบ วอล์กอิน ${p}`;
    await loginDemo(page, "staff");
    await switchShop(page, LAWAN);
    await page.getByRole("link", { name: "สร้างนัด" }).filter({ visible: true }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: "สร้างนัดแทนลูกค้า" })).toBeVisible();
    await expectNoSeriousAxeViolations(page);

    await page.getByRole("radio", { name: /ทรีตเมนต์/ }).check();
    await page.getByRole("radio", { name: "คุณจูน" }).check();
    const date = await pickDay(page, 5 + p);
    // เลือกเวลาท้ายวัน เพื่อไม่ชนเทสต์ฝั่งลูกค้าที่เลือกเวลาต้นวัน
    const times = page.getByRole("list", { name: "เวลาว่าง" }).getByRole("button");
    await times.last().click();
    await page.getByLabel("ชื่อ-นามสกุล").fill(name);
    await page.getByLabel("เบอร์โทรศัพท์").fill("081-555-0188");
    await expect(page.getByTestId("walkin-summary")).toContainText("ทรีตเมนต์");
    await expectNoSeriousAxeViolations(page);
    await page.getByRole("button", { name: "สร้างนัด", exact: true }).click();

    await expect(page.getByTestId("done-banner")).toContainText("สร้างนัดเรียบร้อยแล้ว");
    await expect(page.getByTestId("booking-contact")).toContainText(name);
    await expect(page.getByTestId("booking-contact")).toContainText("พนักงาน (walk-in หรือโทรมาจอง)");
    await expect(page.getByTestId("booking-status")).toContainText("ยืนยันแล้ว");
    await expect(page.getByTestId("booking-history")).toContainText("โดยพนักงาน");

    await page.goto(`/admin/calendar?date=${date}&view=day`);
    await expect(
      page.locator("[data-booking-id]").filter({ visible: true }).filter({ hasText: name }),
    ).toBeVisible();
  });

  test("ข้อมูลผู้จองไม่ครบ แสดงข้อความภาษาไทยใต้ช่องและไม่สร้างนัด", async ({ page }, testInfo) => {
    const p = projectIndex(testInfo);
    await loginDemo(page, "owner");
    await switchShop(page, LAWAN);
    await page.goto("/admin/bookings/new");
    await page.getByRole("radio", { name: /ทรีตเมนต์/ }).check();
    await page.getByRole("radio", { name: "คุณจูน" }).check();
    await pickDay(page, 7 + p);
    await page.getByRole("list", { name: "เวลาว่าง" }).getByRole("button").last().click();
    await page.getByLabel("ชื่อ-นามสกุล").fill(`คุณทดสอบ ไม่ครบ ${p}`);
    await page.getByLabel("เบอร์โทรศัพท์").fill("123");
    await page.getByRole("button", { name: "สร้างนัด", exact: true }).click();
    await expect(page.getByText("เบอร์โทรต้องเป็นตัวเลข 9–10 หลักขึ้นต้นด้วย 0")).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/bookings\/new/);
  });
});

test.describe("ข้ามร้านไม่ได้", () => {
  test("ผู้ใช้ที่กำลังใช้ร้าน A เปิดนัดของร้าน B ไม่ได้ (ไม่พบนัด) แต่สลับไปร้าน B แล้วเปิดได้", async ({ page }) => {
    const court = createBookingInDb("court-one", "days:1");
    await loginDemo(page, "staff");
    await switchShop(page, LAWAN);
    await page.goto(`/admin/bookings/${court.bookingId}`);
    await expect(page.getByRole("heading", { level: 1, name: "ไม่พบนัดนี้ในร้านที่เลือก" })).toBeVisible();
    await expect(page.getByTestId("booking-contact")).toHaveCount(0);

    await page.goto("/admin");
    await switchShop(page, COURT);
    await page.goto(`/admin/bookings/${court.bookingId}`);
    await expect(page.getByTestId("booking-contact")).toBeVisible();
  });

  test("คุกกี้ร้านที่ถูกแก้เป็นร้านที่ไม่ได้เป็นสมาชิกไม่มีผล (ใช้ร้านของตัวเอง)", async ({ page, context }) => {
    await loginDemo(page, "staff");
    await context.addCookies([
      {
        name: "tb-admin-tenant",
        value: "11111111-1111-4111-8111-111111111111",
        url: page.url(),
      },
    ]);
    await page.goto("/admin");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("ภาพรวม");
    await expect(page.getByLabel("ร้านที่จัดการ").locator("option:checked")).toHaveCount(1);
  });
});

test.describe("กล่องข้อความและงานล้มเหลว", () => {
  test("งานแจ้งเตือนที่ล้มเหลวของร้านแสดงช่องทาง เทมเพลต จำนวนครั้ง สาเหตุ และมีตัวนับบนเมนู/แดชบอร์ด", async ({
    page,
  }) => {
    const { token } = createBookingInDb("puifai-pet", "days:1");
    failEmailJob(token, "RESEND_HTTP_503");
    await loginDemo(page, "owner");
    await switchShop(page, "ปุยฝ้าย เพ็ทกรูมมิ่ง");
    await expect(page.getByTestId("stat-failed")).not.toContainText(/^0/);
    await expect(page.getByTestId("failed-badge").first()).toBeAttached();
    await page.goto("/admin/inbox#failed");
    const job = page.getByTestId("failed-job").filter({ hasText: "RESEND_HTTP_503" }).first();
    await expect(job).toContainText("ล้มเหลว");
    await expect(job).toContainText("อีเมล");
    await expect(job).toContainText("จองสำเร็จ");
    await expect(job).toContainText("ลองแล้ว 5 ครั้ง");
    await expect(job).toContainText("ผู้รับ t***@example.com");
    await expectNoSeriousAxeViolations(page);

    // ร้านอื่นไม่เห็นงานของร้านนี้
    await switchShop(page, LAWAN);
    await page.goto("/admin/inbox");
    await expect(page.getByTestId("failed-job").filter({ hasText: "RESEND_HTTP_503" })).toHaveCount(
      0,
    );
  });
});
