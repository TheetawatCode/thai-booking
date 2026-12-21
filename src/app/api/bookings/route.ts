/**
 * POST /api/bookings: ลูกค้าสร้างนัด (Spec §7, §10) ตรรกะอยู่ใน src/server/http/bookings.ts
 * ร้านมาจาก tenantSlug เท่านั้น ห้าม log body/token (CLAUDE.md กฎข้อ 5)
 */
import { defaultDeps, handleCreateBooking } from "@/server/http/bookings";

export async function POST(request: Request): Promise<Response> {
  return handleCreateBooking(request, defaultDeps());
}
