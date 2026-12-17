/** ธีมตาม docs/design/tokens.json: A หลังบ้าน, B ซาลอน, P คอร์ต (มืด), H กรูมมิ่ง */
export const THEME_IDS = ["admin", "salon", "court", "pet"] as const;
export type ThemeId = (typeof THEME_IDS)[number];

/** แปลง Tenant.themeKey เป็นธีมที่มีจริง ค่าที่ไม่รู้จักหรือว่างถอยกลับไปใช้ admin */
export function resolveThemeId(key: string | null | undefined): ThemeId {
  return THEME_IDS.find((id) => id === key) ?? "admin";
}
