import { defaultDeps } from "@/server/http/bookings";
import { handleManageAvailability } from "@/server/http/manage";

export async function POST(request: Request): Promise<Response> {
  return handleManageAvailability(request, defaultDeps());
}
