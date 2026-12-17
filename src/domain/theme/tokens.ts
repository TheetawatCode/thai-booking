import type { ThemeId } from "./theme-id";

/** ส่วนของ docs/design/tokens.json ที่ใช้สร้าง CSS */
export interface DesignTokens {
  color: {
    tokens: { name: string; value: Partial<Record<ThemeId, string>> }[];
  };
  type: { families: Record<string, string> };
  radius: { tokens: { name: string; value: string }[] };
  layout: { tokens: { name: string; value: string }[] };
}

/** สีของ token ในธีมที่ระบุ ถ้าธีมนั้นไม่มีค่าให้ใช้ค่าของ admin */
export function resolveColor(tokens: DesignTokens, name: string, theme: ThemeId): string {
  const token = tokens.color.tokens.find((t) => t.name === name);
  if (!token) throw new RangeError(`ไม่มี token สีชื่อ ${name} ใน docs/design/tokens.json`);
  const value = token.value[theme] ?? token.value.admin;
  if (value === undefined) throw new RangeError(`token ${name} ไม่มีค่าของ admin ให้ถอยกลับไปใช้`);
  return value;
}
