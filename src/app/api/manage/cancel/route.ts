import { defaultDeps } from "@/server/http/bookings";
import { handleManageCancel } from "@/server/http/manage";

export async function POST(request: Request): Promise<Response> {
  return handleManageCancel(request, defaultDeps());
}
