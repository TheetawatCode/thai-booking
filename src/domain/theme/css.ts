import type { ThemeId } from "./theme-id";
import { resolveColor, type DesignTokens } from "./tokens";

const HEADER = "/* สร้างจาก docs/design/tokens.json ด้วย pnpm themes:build ห้ามแก้ด้วยมือ */";

/** ตระกูลฟอนต์ใน tokens.type.families ที่แต่ละธีมใช้ (ชื่อตัวแปรของ next/font อยู่ใน src/app/fonts.ts) */
const FONTS: Record<ThemeId, { body: string; display: string }> = {
  admin: { body: "sans", display: "sans" },
  salon: { body: "salon", display: "salon-display" },
  court: { body: "sport", display: "sport" },
  pet: { body: "sport", display: "sport" },
};

const FONT_LOADER_VAR: Record<string, string> = {
  sans: "--font-plex-sans-thai",
  salon: "--font-anuphan",
  "salon-display": "--font-trirong",
  sport: "--font-kanit",
};

/**
 * รูปทรงปุ่มและการ์ดต่อธีม (design README: salon ปุ่ม 2px, court ปุ่ม radius-md, pet การ์ด radius-xl)
 * admin และ pet ไม่ได้กำหนดไว้ จึงใช้ radius-sm และ radius-md (DECISIONS 2569-12-17)
 */
const SHAPES: Record<ThemeId, { button: string; card: string }> = {
  admin: { button: "var(--radius-sm)", card: "var(--radius-lg)" },
  salon: { button: "2px", card: "var(--radius-lg)" },
  court: { button: "var(--radius-md)", card: "var(--radius-lg)" },
  pet: { button: "var(--radius-md)", card: "var(--radius-xl)" },
};

function fontStack(tokens: DesignTokens, family: string): string {
  const stack = tokens.type.families[family];
  const loader = FONT_LOADER_VAR[family];
  if (stack === undefined || loader === undefined) {
    throw new RangeError(`ไม่มีตระกูลฟอนต์ ${family} ใน docs/design/tokens.json`);
  }
  return `var(${loader}), ${stack}`;
}

/** ไฟล์ src/themes/{id}.css: CSS variable ชื่อเดียวกับ token ภายใต้ [data-theme="{id}"] */
export function renderThemeCss(tokens: DesignTokens, theme: ThemeId): string {
  const selector = theme === "admin" ? ':root, [data-theme="admin"]' : `[data-theme="${theme}"]`;
  const lines = [
    ...tokens.color.tokens.map((t) => `  --${t.name}: ${resolveColor(tokens, t.name, theme)};`),
    `  --theme-font-body: ${fontStack(tokens, FONTS[theme].body)};`,
    `  --theme-font-display: ${fontStack(tokens, FONTS[theme].display)};`,
    `  --shape-button: ${SHAPES[theme].button};`,
    `  --shape-card: ${SHAPES[theme].card};`,
  ];
  return `${HEADER}\n${selector} {\n${lines.join("\n")}\n}\n`;
}

/** src/themes/base.css: map token เข้า @theme ของ Tailwind v4 (ค่าสีอ่านจากตัวแปรของธีมแบบ inline) */
export function renderBaseCss(tokens: DesignTokens): string {
  const colors = tokens.color.tokens.map((t) => `  --color-${t.name}: var(--${t.name});`);
  const radii = tokens.radius.tokens.map((t) => `  --${t.name}: ${t.value};`);
  const layout = tokens.layout.tokens.map((t) => {
    const prop = t.name === "phone-width" ? "--container-phone-width" : `--spacing-${t.name}`;
    return `  ${prop}: ${t.value};`;
  });
  return [
    HEADER,
    "@theme {",
    "  /* ปิดพาเลตสีของ Tailwind ใช้ได้แต่ token เชิงความหมายด้านล่าง */",
    "  --color-*: initial;",
    "  --color-transparent: transparent;",
    "  --color-current: currentColor;",
    ...radii,
    ...layout,
    "}",
    "",
    "@theme inline {",
    ...colors,
    "  --radius-button: var(--shape-button);",
    "  --radius-card: var(--shape-card);",
    "  --font-body: var(--theme-font-body);",
    "  --font-display: var(--theme-font-display);",
    "}",
    "",
  ].join("\n");
}
