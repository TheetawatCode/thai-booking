/**
 * POST /api/bookings: ลูกค้าสร้างนัด (Spec §7, §10)
 * ร้านมาจาก tenantSlug เท่านั้น (ฟิลด์อื่นที่เกินมาถูกเมิน) ห้าม log body/token (CLAUDE.md กฎข้อ 5)
 */
import { createBooking, type FailureCode } from "@/server/booking";
import { systemClock } from "@/server/clock";
import { getPrisma } from "@/server/db";

const NO_STORE = { "cache-control": "no-store" } as const;

const STATUS: Partial<Record<FailureCode, number>> = {
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  ANY_NOT_ALLOWED: 422,
  SLOT_UNAVAILABLE: 409,
  SLOT_TAKEN: 409,
};

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      {
        ok: false,
        code: "INVALID_INPUT",
        issues: [{ path: "", message: "ข้อมูลที่ส่งมาไม่ถูกต้อง กรุณาลองจองใหม่อีกครั้ง" }],
      },
      { status: 400, headers: NO_STORE },
    );
  }

  const result = await createBooking(
    { prisma: getPrisma(), clock: systemClock },
    body as Parameters<typeof createBooking>[1],
  );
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
  return Response.json(result, { status: STATUS[result.code] ?? 400, headers: NO_STORE });
}
