import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

const DEMO_TEXT = "เว็บไซต์สาธิต · ข้อมูลทั้งหมดเป็นข้อมูลสมมติ";

const SHOPS = [
  {
    slug: "lawan-atelier",
    name: "LAWAN ATELIER",
    theme: "salon",
    canvas: "rgb(247, 243, 238)",
    bodyFont: /Anuphan/i,
    displayFont: /Trirong/i,
    label: "สไตลิสต์",
    headline: "เลือกสไตลิสต์ที่เข้าใจคุณ",
    cta: { role: "link", name: "จองเวลา" },
    services: [
      ["ตัดผมสั้น", "60 นาที", "1,200 บาท"],
      ["ตัดผมยาว + ไดร์", "75 นาที", "1,500 บาท"],
      ["ทำสีบาลายาจ", "180 นาที", "4,500 บาท"],
      ["ทรีตเมนต์", "45 นาที", "1,800 บาท"],
      ["โกนหนวด", "30 นาที", "800 บาท"],
    ],
    people: ["คุณพลอย", "คุณแม็กซ์", "คุณจูน"],
  },
  {
    slug: "court-one",
    name: "คอร์ทวัน แบดมินตัน",
    theme: "court",
    canvas: "rgb(15, 15, 16)",
    bodyFont: /Kanit/i,
    displayFont: /Kanit/i,
    label: "คอร์ต",
    headline: "คืนนี้ว่างตรงไหน",
    cta: { role: "button", name: "จองเลย" },
    services: [],
    people: [],
  },
  {
    slug: "puifai-pet",
    name: "ปุยฝ้าย เพ็ทกรูมมิ่ง",
    theme: "pet",
    canvas: "rgb(255, 255, 255)",
    bodyFont: /Kanit/i,
    displayFont: /Kanit/i,
    label: "ช่างกรูม",
    headline: "อาบน้ำ ตัดขน ให้หอมฟู",
    cta: { role: "link", name: /เลือกเวลาสำหรับน้อง/ },
    services: [],
    people: [],
  },
] as const;

async function expectNoSeriousAxeViolations(page: Page) {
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

test.describe("หน้าแรกเลือกร้าน", () => {
  test("แสดงร้านรอบ 1 ที่เข้าได้ และร้านรอบ 2–3 เป็น 'เร็วๆ นี้' ที่กดไม่ได้", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("note")).toHaveText(DEMO_TEXT);
    for (const shop of SHOPS) {
      await expect(page.getByRole("link", { name: new RegExp(shop.name) })).toHaveAttribute(
        "href",
        `/${shop.slug}`,
      );
    }
    await expect(page.getByText("เร็วๆ นี้", { exact: true })).toHaveCount(7);
    await expect(page.getByRole("link", { name: /บ้านใบเตย/ })).toHaveCount(0);
    await expectNoSeriousAxeViolations(page);
  });

  test("/about อธิบายโปรเจกต์ มีป้ายสาธิต และ axe ไม่พบ violation ร้ายแรง", async ({ page }) => {
    await page.goto("/about");
    await expect(page.getByRole("note")).toHaveText(DEMO_TEXT);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("เกี่ยวกับโปรเจกต์");
    await expectNoSeriousAxeViolations(page);
  });
});

for (const shop of SHOPS) {
  test.describe(`ร้าน ${shop.slug}`, () => {
    test("เปิดหน้าแรกของร้านได้ เห็น DemoBanner ธีมและฟอนต์ถูกต้อง", async ({ page }) => {
      const response = await page.goto(`/${shop.slug}`);
      expect(response?.status()).toBe(200);

      const root = page.getByTestId("tenant-root");
      await expect(root).toHaveAttribute("data-theme", shop.theme);
      await expect(page.getByRole("note")).toHaveText(DEMO_TEXT);
      await expect(page.getByRole("heading", { level: 1 })).toContainText(shop.headline);
      await expect(root).toContainText(shop.name);
      await expect(root).toHaveCSS("background-color", shop.canvas);

      const fonts = await page.evaluate(() => {
        const heading = document.querySelector("h1");
        const body = document.querySelector("[data-testid=tenant-root]");
        return {
          body: body ? getComputedStyle(body).fontFamily : "",
          display: heading ? getComputedStyle(heading).fontFamily : "",
        };
      });
      expect(fonts.body).toMatch(shop.bodyFont);
      expect(fonts.display).toMatch(shop.displayFont);
    });

    test("แสดงบริการ ระยะเวลา ราคา และรายชื่อ" + shop.label, async ({ page }) => {
      await page.goto(`/${shop.slug}`);
      // ชื่อบริการอาจซ้ำกับความถนัดของสไตลิสต์ จึงดูเฉพาะส่วน "บริการ"
      const list = shop.services.length > 0 ? page.getByRole("region", { name: "บริการ" }) : page;
      for (const [name, ...facts] of shop.services) {
        const item = list.getByRole("listitem").filter({ hasText: name });
        await expect(item.first()).toBeVisible();
        for (const fact of facts) await expect(item.first()).toContainText(fact);
      }
      for (const person of shop.people) {
        await expect(page.getByRole("listitem").filter({ hasText: person }).first()).toBeVisible();
      }
    });

    test("ปุ่มจองหลักมีพื้นที่กดไม่ต่ำกว่า 44px และเนื้อหาไม่ล้นจอ", async ({ page }) => {
      await page.goto(`/${shop.slug}`);
      const button = page.getByRole(shop.cta.role, { name: shop.cta.name });
      await expect(button).toBeVisible();
      const box = await button.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });

    test("axe ไม่พบ violation ระดับ serious/critical", async ({ page }) => {
      await page.goto(`/${shop.slug}`);
      await expect(page.getByTestId("tenant-root")).toBeVisible();
      await expectNoSeriousAxeViolations(page);
    });
  });
}

test("สลับร้านแล้วธีมเปลี่ยนจริง: สีพื้นของ 3 ร้านต่างกันทั้งหมด", async ({ page }) => {
  const seen = new Set<string>();
  for (const shop of SHOPS) {
    await page.goto(`/${shop.slug}`);
    const color = await page
      .getByTestId("tenant-root")
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    seen.add(`${shop.theme}:${color}`);
  }
  expect(seen.size).toBe(3);
  const colors = [...seen].map((s) => s.split(":")[1]);
  expect(colors[0]).not.toBe(colors[1]);
  expect(colors[1]).not.toBe(colors[2]);
});

test("slug ที่ไม่มีร้านได้ HTTP 404 พร้อมหน้าไม่พบร้านที่บอกทางกลับ และไม่ให้ index", async ({ page }) => {
  const response = await page.goto("/no-such-shop");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "ไม่พบร้านนี้" })).toBeVisible();
  await expect(page.getByRole("link", { name: "กลับไปเลือกร้าน" })).toHaveAttribute("href", "/");
  await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
  await expectNoSeriousAxeViolations(page);
});

test("หน้าย่อยของร้านที่ไม่มีอยู่ก็ได้ HTTP 404", async ({ request }) => {
  expect((await request.get("/no-such-shop/book")).status()).toBe(404);
});

test("เส้นทางสงวน (/about) และไฟล์ใน public ไม่ถูกตีเป็นร้าน", async ({ request }) => {
  expect((await request.get("/about")).status()).toBe(200);
  expect((await request.get("/tenants/lawan-atelier/lawan-og.jpg")).status()).toBe(200);
});

test.describe("หน้าร้านตามแบบที่เลือก (M5a)", () => {
  test("L1: สไตลิสต์ทุกคนมีรูปผลงานและเวลาว่างเร็วสุด และลิงก์ไปหน้าจอง", async ({ page }) => {
    await page.goto("/lawan-atelier");
    for (const name of ["คุณพลอย", "คุณแม็กซ์", "คุณจูน"]) {
      const row = page.getByRole("link", { name: new RegExp(name) });
      await expect(row).toHaveAttribute("href", /\/lawan-atelier\/book\?resource=[0-9a-f-]{36}/);
      await expect(row.getByRole("img")).toBeVisible();
      await expect(row).toContainText(
        /ว่างเร็วสุด (\d{2}:\d{2}|พรุ่งนี้ \d{2}:\d{2}|\S+ \d+ \S+ \d{2}:\d{2})/,
      );
    }
    await expect(page.getByText("ตัดผม เริ่ม 1,200 บาท")).toBeVisible();
  });

  test("C1: ตารางเวลา × คอร์ต มีหัวคอร์ต 1–4 แถบวัน 14 วัน และทุกช่องมีคำกำกับ ว่าง/เต็ม", async ({ page }) => {
    await page.goto("/court-one");
    await expect(page.getByTestId("day-chip")).toHaveCount(14);
    await expect(page.getByTestId("day-chip").first()).toContainText("วันนี้");
    await expect(page.getByTestId("day-chip").nth(1)).toContainText("พรุ่งนี้");
    for (const n of [1, 2, 3, 4]) {
      await expect(page.getByRole("columnheader", { name: `คอร์ต ${n}` })).toBeVisible();
    }
    await expect(page.getByText("แตะช่องว่างติดกันเพื่อจองได้สูงสุด 3 ชั่วโมง")).toBeVisible();
    // ปุ่มทุกช่องมีชื่อสำหรับโปรแกรมอ่านหน้าจอครบ: คอร์ต + เวลา + สถานะ (ไม่มีช่องที่อ่านได้แค่ "ว่าง")
    const grid = page.getByRole("table");
    const all = grid.getByRole("button");
    await expect(all.first()).toBeVisible();
    const total = await all.count();
    expect(total).toBeGreaterThanOrEqual(4);
    // นับจากชื่อที่เบราว์เซอร์คำนวณจริง (accessible name) ต้องครบทุกปุ่ม
    const named = grid.getByRole("button", {
      name: /^คอร์ต [1-4] เวลา \d\d:\d\d (ว่าง|เต็ม|ปิด|เลือก)$/,
    });
    await expect(named).toHaveCount(total);
    // ทุกช่องมีทั้งคำกำกับและเป็นปุ่มที่กดได้ ≥ 44px
    const first = page.getByRole("button", { name: /^คอร์ต 1 เวลา \d\d:\d\d (ว่าง|เต็ม)$/ }).first();
    await expect(first).toContainText(/ว่าง|เต็ม/);
    expect((await first.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  });

  test("P1: เลือกขนาด S/M/L แล้วเห็นราคาและเวลาทันที และปุ่มจองเปลี่ยนตามขนาด", async ({ page }) => {
    await page.goto("/puifai-pet");
    const summary = page.getByTestId("size-summary");
    // ค่าเริ่มต้นตามแบบคือขนาด M
    await expect(page.getByRole("radio", { name: /ขนาด M/ })).toBeChecked();
    await expect(summary).toContainText("650 บาท");
    await expect(summary).toContainText("90 นาที");
    for (const [size, price, duration] of [
      ["S", "450 บาท", "60 นาที"],
      ["L", "900 บาท", "120 นาที"],
    ] as const) {
      await page.getByRole("radio", { name: new RegExp(`ขนาด ${size}`) }).check();
      await expect(summary).toContainText(price);
      await expect(summary).toContainText(duration);
    }
    await expect(page.getByRole("link", { name: /เลือกเวลาสำหรับน้องตัวใหญ่/ })).toBeVisible();
  });

  test("L1: สไตลิสต์คนที่ 3 และบริการสุดท้ายมองเห็นได้เมื่อเลื่อนดู ไม่ถูกแถบปุ่มด้านล่างบัง", async ({ page }) => {
    await page.goto("/lawan-atelier");
    const stylist = page.locator('li:has(a[href*="/book?resource="])').nth(2);
    await expectClearOfStickyBar(page, stylist, "into-view");
    const lastService = page.getByRole("region", { name: "บริการ" }).getByRole("listitem").last();
    await expectClearOfStickyBar(page, lastService, "bottom");
  });

  test("เลื่อนลงสุดแล้วแถวเวลาสุดท้ายของตารางคอร์ตไม่ถูกแถบสรุปบัง (C1)", async ({ page }) => {
    await page.goto("/court-one");
    const rows = page.getByRole("table").getByRole("row");
    await expect(rows.nth(1)).toBeVisible();
    await expectClearOfStickyBar(page, rows.last(), "bottom");
  });
});

async function expectClearOfStickyBar(page: Page, item: Locator, how: "bottom" | "into-view") {
  await expect(item).toBeVisible();
  if (how === "bottom") {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  } else {
    await item.scrollIntoViewIfNeeded();
  }
  await expect(item).toBeInViewport();
  const bar = page.getByTestId("sticky-bar");
  await expect(bar).toBeVisible();
  const [i, b] = await Promise.all([item.boundingBox(), bar.boundingBox()]);
  expect(i && b).toBeTruthy();
  // ขอบล่างของรายการต้องอยู่เหนือขอบบนของแถบ (เผื่อเศษพิกเซล 1px)
  expect(i!.y + i!.height).toBeLessThanOrEqual(b!.y + 1);
}
