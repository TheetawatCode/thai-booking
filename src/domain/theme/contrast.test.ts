import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { contrastRatio } from "./contrast";
import { THEME_IDS, type ThemeId } from "./theme-id";
import { resolveColor, type DesignTokens } from "./tokens";

const tokens = JSON.parse(
  readFileSync(join(process.cwd(), "docs/design/tokens.json"), "utf8"),
) as DesignTokens;

describe("contrastRatio", () => {
  it("ดำบนขาวได้ 21:1 และสลับด้านได้ค่าเท่ากัน", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 5);
  });

  it("สีเดียวกันได้ 1:1", () => {
    expect(contrastRatio("#1f4fd8", "#1F4FD8")).toBeCloseTo(1, 5);
  });

  it("รับ hex แบบสั้น 3 หลัก", () => {
    expect(contrastRatio("#fff", "#000")).toBeCloseTo(21, 5);
  });

  it("ค่าที่ไม่ใช่ hex ต้องแจ้งข้อผิดพลาดที่บอกค่าที่ผิด", () => {
    expect(() => contrastRatio("navy", "#fff")).toThrow(/navy/);
  });
});

// คู่ข้อความ/พื้นหลังที่ README ของ design system ระบุว่าต้องผ่าน 4.5:1 ในทุกธีม
const TEXT_PAIRS: [fg: string, bg: string][] = [
  ["ink", "canvas"],
  ["ink", "surface"],
  ["ink-muted", "canvas"],
  ["ink-muted", "surface"],
  ["ink", "brand-tint"],
  ["ink", "demo-banner"],
  ["on-brand", "brand"],
  ["on-accent", "accent"],
  ["on-slot-free", "slot-free"],
  ["on-slot-taken", "slot-taken"],
  ["success", "success-tint"],
  ["warning", "warning-tint"],
  ["danger", "danger-tint"],
];

describe("คอนทราสต์ของ token ในไฟล์ออกแบบ (WCAG AA)", () => {
  const cases = THEME_IDS.flatMap((theme) =>
    TEXT_PAIRS.map(([fg, bg]) => [theme, fg, bg] as [ThemeId, string, string]),
  );

  it.each(cases)("ธีม %s: %s บน %s ได้อย่างน้อย 4.5:1", (theme, fg, bg) => {
    const ratio = contrastRatio(resolveColor(tokens, fg, theme), resolveColor(tokens, bg, theme));
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });

  it.each(THEME_IDS)("ธีม %s: วงโฟกัสเห็นชัดบนพื้น canvas อย่างน้อย 3:1", (theme) => {
    const ratio = contrastRatio(
      resolveColor(tokens, "focus", theme),
      resolveColor(tokens, "canvas", theme),
    );
    expect(ratio).toBeGreaterThanOrEqual(3);
  });
});
