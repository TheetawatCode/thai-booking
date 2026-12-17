import { describe, expect, it } from "vitest";

import { THEME_IDS, resolveThemeId } from "./theme-id";

describe("resolveThemeId", () => {
  it("มีธีมครบ 4 ตัวตามไฟล์ออกแบบ: admin, salon, court, pet", () => {
    expect([...THEME_IDS]).toEqual(["admin", "salon", "court", "pet"]);
  });

  it.each(THEME_IDS)("ธีม %s ที่เก็บใน Tenant.themeKey ใช้ตามนั้น", (id) => {
    expect(resolveThemeId(id)).toBe(id);
  });

  it("ค่าที่ไม่รู้จัก (เช่น ค่าเก่า 'B') ถอยกลับไปใช้ธีม admin", () => {
    expect(resolveThemeId("B")).toBe("admin");
    expect(resolveThemeId("")).toBe("admin");
  });

  it("ค่าว่างหรือไม่ได้ส่งมา ถอยกลับไปใช้ธีม admin", () => {
    expect(resolveThemeId(null)).toBe("admin");
    expect(resolveThemeId(undefined)).toBe("admin");
  });

  it("ไม่ตีความชื่อที่เป็น property ของ object เช่น 'constructor' เป็นธีม", () => {
    expect(resolveThemeId("constructor")).toBe("admin");
    expect(resolveThemeId("__proto__")).toBe("admin");
  });
});
