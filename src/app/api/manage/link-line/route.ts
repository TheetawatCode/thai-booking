import { defaultDeps } from "@/server/http/bookings";
import { handleManageLinkLine } from "@/server/http/manage";

export async function POST(request: Request): Promise<Response> {
  return handleManageLinkLine(request, defaultDeps());
}
