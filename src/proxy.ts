import { NextResponse, type NextRequest } from "next/server";

import { tenantSlugOf } from "@/domain/tenant";
import { getPrisma } from "@/server/db";
import { getLimiters, guardManagePage } from "@/server/http/limits";

/**
 * ตรวจว่า /{slug} เป็นร้านที่มีอยู่ก่อนเริ่ม stream เพื่อให้ slug ที่ไม่มีได้ HTTP 404 จริง
 * (notFound() ใน Suspense หลัง stream เริ่มแล้วคืน 200 ได้อย่างเดียว ดู docs ของ Next: loading.md#status-codes)
 * ใช้ query เบาๆ ครั้งเดียวต่อคำขอ ส่วนการเลือกข้อมูลของร้านยังทำในหน้าตามเดิม
 */
export async function proxy(request: NextRequest) {
  const limited = guardManagePage(request, getLimiters());
  if (limited) return limited;
  const slug = tenantSlugOf(request.nextUrl.pathname);
  if (slug === null) return NextResponse.next();
  const found = await getPrisma().tenant.count({ where: { slug } });
  if (found > 0) return NextResponse.next();
  return NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404 });
}

export const config = {
  // ข้ามไฟล์ static และ path ภายใน (ส่วนที่เหลือ tenantSlugOf กรองต่อ)
  matcher: ["/((?!_next/|api/|tenants/|.*\\\\..*).+)"],
};
