import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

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
    services: [["เช่าคอร์ต", "180 บาท", "1–3 ชั่วโมง"]],
    people: ["คอร์ต 1", "คอร์ต 2", "คอร์ต 3", "คอร์ต 4"],
  },
  {
    slug: "puifai-pet",
    name: "ปุยฝ้าย เพ็ทกรูมมิ่ง",
    theme: "pet",
    canvas: "rgb(255, 255, 255)",
    bodyFont: /Kanit/i,
    displayFont: /Kanit/i,
    label: "ช่างกรูม",
    services: [
      ["อาบน้ำ + ตัดขน", "เริ่มต้น 450 บาท"],
      ["ไซส์ S", "60 นาที", "450 บาท"],
      ["ไซส์ M", "90 นาที", "650 บาท"],
      ["ไซส์ L", "120 นาที", "900 บาท"],
    ],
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
      await expect(page.getByRole("heading", { level: 1 })).toContainText(shop.name);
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
      for (const [name, ...facts] of shop.services) {
        const item = page.getByRole("listitem").filter({ hasText: name });
        await expect(item.first()).toBeVisible();
        for (const fact of facts) await expect(item.first()).toContainText(fact);
      }
      await expect(page.getByRole("heading", { name: shop.label, exact: true })).toBeVisible();
      for (const person of shop.people) {
        await expect(page.getByRole("listitem").filter({ hasText: person }).first()).toBeVisible();
      }
    });

    test("ปุ่มจองคิวมีพื้นที่กดไม่ต่ำกว่า 44px และเนื้อหาไม่ล้นจอ", async ({ page }) => {
      await page.goto(`/${shop.slug}`);
      const button = page.getByRole("button", { name: /จองคิว/ });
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
