import { defaultDeps } from "@/server/http/bookings";
import { handleManageCalendar } from "@/server/http/manage";

export async function GET(
  request: Request,
  ctx: { params: Promise<{ tenant: string; token: string }> },
): Promise<Response> {
  const { tenant, token } = await ctx.params;
  return handleManageCalendar(request, defaultDeps(), { tenantSlug: tenant, token });
}
