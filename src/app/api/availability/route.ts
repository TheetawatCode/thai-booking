/**
 * GET /api/availability?tenant={slug}&service={id}&options={id,id}
 * เวลาว่าง 14 วันของบริการ (ทุก resource) ใช้ที่หน้าจองและตารางคอร์ต
 * ร้านมาจาก slug เท่านั้น ไม่มีข้อมูลส่วนตัวของลูกค้าในคำตอบ
 */
import { systemClock } from "@/server/clock";
import { getPrisma } from "@/server/db";
import { getAvailability } from "@/server/booking";

const NO_STORE = { "cache-control": "no-store" } as const;

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const options = params.get("options");
  const result = await getAvailability(
    { prisma: getPrisma(), clock: systemClock },
    {
      tenantSlug: params.get("tenant") ?? "",
      serviceId: params.get("service") ?? "",
      optionIds: options ? options.split(",") : [],
    },
  );
  if (result.ok) {
    return Response.json(
      { timezone: result.timezone, today: result.today, days: result.days },
      { headers: NO_STORE },
    );
  }
  const status = result.code === "NOT_FOUND" ? 404 : 400;
  return Response.json(result, { status, headers: NO_STORE });
}
