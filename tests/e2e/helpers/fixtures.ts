import { randomBytes } from "node:crypto";

import { test as base, expect } from "@playwright/test";

/**
 * ทุกเทสต์ใช้ IP ปลอมของตัวเองผ่าน X-Forwarded-For เพื่อไม่ชน rate limit ต่อ IP (Spec §8)
 * ระหว่างเทสต์ที่รันขนานกันและรันซ้ำจากเครื่องเดียวกัน (เทสต์ที่ทดสอบ 429 ใช้ IP ของตัวเองเช่นกัน)
 */
export const test = base.extend({
  context: async ({ context }, use) => {
    const [a, b, c] = randomBytes(3);
    await context.setExtraHTTPHeaders({ "x-forwarded-for": `10.${a}.${b}.${c}` });
    // eslint-disable-next-line react-hooks/rules-of-hooks -- `use` ของ Playwright fixture ไม่ใช่ React hook
    await use(context);
  },
});

export { expect };
