/** POST /api/bookings: สร้างนัด (ร้านมาจาก tenantSlug เท่านั้น ห้าม log body) */
import { createBooking } from "@/server/booking";
import { getPrisma } from "@/server/db";
import { systemClock } from "@/server/clock";

import type { HttpDeps } from "./deps";
import { getLimiters, limit } from "./limits";
import { FAILURE_STATUS, failureMessage } from "./messages";

const NO_STORE = { "cache-control": "no-store" } as const;

export function defaultDeps(): HttpDeps {
  return {
    prisma: getPrisma(),
    clock: systemClock,
    limiters: getLimiters(),
    lineMode: (process.env["LINE_MODE"] ?? "mock") === "live" ? "live" : "mock",
  };
}

export async function handleCreateBooking(request: Request, deps: HttpDeps): Promise<Response> {
  const blocked = limit(request, deps.limiters.bookings, "bookings");
  if (blocked) return blocked;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      {
        ok: false,
        code: "INVALID_INPUT",
        issues: [{ path: "", message: "ข้อมูลที่ส่งมาไม่ถูกต้อง กรุณาลองจองใหม่อีกครั้ง" }],
        message: "ข้อมูลที่ส่งมาไม่ถูกต้อง กรุณาลองจองใหม่อีกครั้ง",
      },
      { status: 400, headers: NO_STORE },
    );
  }

  const result = await createBooking(deps, body as Parameters<typeof createBooking>[1]);
  if (result.ok) {
    const { booking, manageToken } = result;
    return Response.json(
      {
        ok: true,
        manageToken,
        booking: {
          id: booking.id,
          status: booking.status,
          startsAt: booking.startsAt,
          endsAt: booking.endsAt,
        },
      },
      { status: 201, headers: NO_STORE },
    );
  }
  return Response.json(
    { ...result, message: failureMessage(result) },
    { status: FAILURE_STATUS[result.code] ?? 400, headers: NO_STORE },
  );
}
