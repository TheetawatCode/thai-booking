import { describe, expect, it } from "vitest";

import { tenantSlugOf } from "./slug";

describe("tenantSlugOf", () => {
  it.each([
    ["/lawan-atelier", "lawan-atelier"],
    ["/lawan-atelier/", "lawan-atelier"],
    ["/court-one/book", "court-one"],
    ["/puifai-pet/manage/abc123", "puifai-pet"],
  ])("%s เป็นเส้นทางของร้าน %s", (path, slug) => {
    expect(tenantSlugOf(path)).toBe(slug);
  });

  it.each(["/", "", "/about", "/privacy", "/admin", "/admin/login", "/api/jobs/dispatch"])(
    "%s ไม่ใช่เส้นทางของร้าน",
    (path) => {
      expect(tenantSlugOf(path)).toBeNull();
    },
  );

  it("ไฟล์ static และ path ภายในของ Next ไม่ใช่เส้นทางของร้าน", () => {
    expect(tenantSlugOf("/favicon.ico")).toBeNull();
    expect(tenantSlugOf("/tenants/lawan-atelier/lawan-og.jpg")).toBeNull();
    expect(tenantSlugOf("/_next/static/chunk.js")).toBeNull();
  });

  it("slug ที่ถูก encode ถูกถอดรหัสก่อนส่งต่อ และ encode ที่เสียถือว่าไม่ใช่ร้าน", () => {
    expect(tenantSlugOf("/%E0%B8%A3%E0%B9%89%E0%B8%B2%E0%B8%99")).toBe("ร้าน");
    expect(tenantSlugOf("/%E0%A4%A")).toBeNull();
  });
});
