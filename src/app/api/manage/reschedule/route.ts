import { defaultDeps } from "@/server/http/bookings";
import { handleManageReschedule } from "@/server/http/manage";

export async function POST(request: Request): Promise<Response> {
  return handleManageReschedule(request, defaultDeps());
}
