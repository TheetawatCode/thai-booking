const PALETTE =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const UTILITY =
  "bg|text|border|ring|outline|fill|stroke|from|via|to|divide|decoration|accent|caret|shadow|placeholder";

const PATTERNS: RegExp[] = [
  // hex ต้องไม่ใช่ส่วนของชื่อ (#main-content, #content) จึงบังคับให้ตัวอักษรถัดไปไม่ใช่ตัวอักษร/ขีด
  /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![0-9a-zA-Z_-])/g,
  /\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb)\(/g,
  new RegExp(`\\b(?:${UTILITY})-(?:${PALETTE})-\\d{2,3}\\b`, "g"),
  new RegExp(`\\b(?:${UTILITY})-(?:white|black)\\b`, "g"),
];

/** สีที่ใส่ตรงๆ ในซอร์ส (hex, rgb/hsl/oklch, สีพาเลตของ Tailwind) ที่คอมโพเนนต์ห้ามใช้ */
export function findRawColors(source: string): string[] {
  return PATTERNS.flatMap((pattern) => source.match(pattern) ?? []);
}
