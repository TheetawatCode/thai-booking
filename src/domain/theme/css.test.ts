import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { renderBaseCss, renderThemeCss } from "./css";
import { THEME_IDS } from "./theme-id";
import { resolveColor, type DesignTokens } from "./tokens";

const root = process.cwd();
const tokens = JSON.parse(
  readFileSync(join(root, "docs/design/tokens.json"), "utf8"),
) as DesignTokens;
const read = (file: string) => readFileSync(join(root, "src/themes", file), "utf8");

describe("ไฟล์ธีมใน src/themes ตรงกับ docs/design/tokens.json", () => {
  it.each(THEME_IDS)("%s.css ตรงกับที่สร้างจาก token (ถ้าไม่ตรงให้รัน pnpm themes:build)", (id) => {
    expect(read(`${id}.css`)).toBe(renderThemeCss(tokens, id));
  });

  it("base.css ตรงกับที่สร้างจาก token (ถ้าไม่ตรงให้รัน pnpm themes:build)", () => {
    expect(read("base.css")).toBe(renderBaseCss(tokens));
  });
});

describe("renderThemeCss", () => {
  it.each(THEME_IDS)("ธีม %s ประกาศ CSS variable ครบทุก token สี ชื่อเดียวกับ token", (id) => {
    const css = renderThemeCss(tokens, id);
    for (const token of tokens.color.tokens) {
      expect(css).toContain(`--${token.name}: ${resolveColor(tokens, token.name, id)};`);
    }
  });

  it("ธีม admin ใช้เป็นค่าเริ่มต้นของ :root ด้วย ส่วนธีมอื่นใช้ [data-theme] เท่านั้น", () => {
    expect(renderThemeCss(tokens, "admin")).toContain(':root, [data-theme="admin"] {');
    for (const id of ["salon", "court", "pet"] as const) {
      const css = renderThemeCss(tokens, id);
      expect(css).toContain(`[data-theme="${id}"] {`);
      expect(css).not.toContain(":root");
    }
  });

  it("token ที่ธีมไม่มี (success ของ salon และ pet) ใช้ค่าของ admin", () => {
    expect(renderThemeCss(tokens, "salon")).toContain("--success: #11693f;");
    expect(renderThemeCss(tokens, "pet")).toContain("--danger-tint: #fde8e6;");
  });

  it("ธีมที่มีค่าของตัวเอง (court) ไม่ถูกทับด้วยค่า admin", () => {
    const css = renderThemeCss(tokens, "court");
    expect(css).toContain("--canvas: #0F0F10;");
    expect(css).toContain("--success: #8BE28B;");
  });

  it("ฟอนต์: admin = IBM Plex Sans Thai, salon = Anuphan + หัวข้อ Trirong, court/pet = Kanit", () => {
    const font = (id: (typeof THEME_IDS)[number], which: "body" | "display") => {
      const match = new RegExp(`--theme-font-${which}: ([^;]+);`).exec(renderThemeCss(tokens, id));
      return match?.[1] ?? "";
    };
    expect(font("admin", "body")).toContain("IBM Plex Sans Thai");
    expect(font("admin", "display")).toContain("IBM Plex Sans Thai");
    expect(font("salon", "body")).toContain('"Anuphan"');
    expect(font("salon", "display")).toContain('"Trirong"');
    expect(font("court", "body")).toContain('"Kanit"');
    expect(font("court", "display")).toContain('"Kanit"');
    expect(font("pet", "body")).toContain('"Kanit"');
    expect(font("pet", "display")).toContain('"Kanit"');
  });

  it("ฟอนต์อ้างตัวแปรของ next/font ก่อน แล้วถอยไปชื่อฟอนต์และฟอนต์ไทยสำรอง", () => {
    expect(renderThemeCss(tokens, "salon")).toContain(
      '--theme-font-body: var(--font-anuphan), "Anuphan", "Noto Sans Thai", system-ui, sans-serif;',
    );
    expect(renderThemeCss(tokens, "salon")).toContain(
      '--theme-font-display: var(--font-trirong), "Trirong", "Noto Serif Thai", serif;',
    );
  });

  it("รูปทรงปุ่ม: salon 2px, court/pet radius-md, admin radius-sm และการ์ด pet ใช้ radius-xl", () => {
    expect(renderThemeCss(tokens, "salon")).toContain("--shape-button: 2px;");
    expect(renderThemeCss(tokens, "court")).toContain("--shape-button: var(--radius-md);");
    expect(renderThemeCss(tokens, "pet")).toContain("--shape-button: var(--radius-md);");
    expect(renderThemeCss(tokens, "admin")).toContain("--shape-button: var(--radius-sm);");
    expect(renderThemeCss(tokens, "pet")).toContain("--shape-card: var(--radius-xl);");
    expect(renderThemeCss(tokens, "salon")).toContain("--shape-card: var(--radius-lg);");
  });

  it("เป็นไฟล์ที่สร้างอัตโนมัติ มีหมายเหตุห้ามแก้ด้วยมือ", () => {
    expect(renderThemeCss(tokens, "salon")).toMatch(/^\/\* สร้างจาก docs\/design\/tokens\.json/);
  });
});

describe("renderBaseCss (map เข้า @theme ของ Tailwind v4)", () => {
  const css = renderBaseCss(tokens);

  it("ปิดพาเลตสีเริ่มต้นของ Tailwind เพื่อให้ใช้ได้แต่ token เชิงความหมาย", () => {
    expect(css).toContain("--color-*: initial;");
    expect(css).toContain("--color-transparent: transparent;");
    expect(css).toContain("--color-current: currentColor;");
  });

  it("map ทุก token สีเป็น --color-{ชื่อ} ที่อ่านจากตัวแปรของธีมแบบ inline", () => {
    expect(css).toContain("@theme inline {");
    for (const token of tokens.color.tokens) {
      expect(css).toContain(`--color-${token.name}: var(--${token.name});`);
    }
  });

  it("radius, ขนาดขั้นต่ำของพื้นที่กด และความกว้างมือถือมาจาก token", () => {
    expect(css).toContain("--radius-sm: 8px;");
    expect(css).toContain("--radius-xl: 20px;");
    expect(css).toContain("--radius-pill: 999px;");
    expect(css).toContain("--spacing-hit-min: 44px;");
    expect(css).toContain("--container-phone-width: 390px;");
  });

  it("map รูปทรงปุ่ม/การ์ดและฟอนต์ของธีมปัจจุบัน", () => {
    expect(css).toContain("--radius-button: var(--shape-button);");
    expect(css).toContain("--radius-card: var(--shape-card);");
    expect(css).toContain("--font-body: var(--theme-font-body);");
    expect(css).toContain("--font-display: var(--theme-font-display);");
  });
});

describe("resolveColor", () => {
  it("token ที่ไม่มีอยู่ในไฟล์ออกแบบต้องแจ้งชื่อที่ผิด", () => {
    expect(() => resolveColor(tokens, "no-such-token", "salon")).toThrow(/no-such-token/);
  });
});
