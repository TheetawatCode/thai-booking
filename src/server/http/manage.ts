/**
 * API หน้าจัดการนัดของลูกค้า: ทุกคำขออ้างนัดด้วย tenantSlug + manage token (ใน body ไม่ใส่ใน URL)
 * ห้าม log token/หมายเหตุ ทุกคำขอผ่าน rate limit ต่อ IP ร่วมกับหน้าจัดการนัด
 */
import {
  cancelBooking,
  getBookingCalendar,
  getBookingSummary,
  getRescheduleAvailability,
  linkLineMock,
  rescheduleBooking,
  type Failure,
} from "@/server/booking";

import type { HttpDeps } from "./deps";
import { limit } from "./limits";
import { FAILURE_STATUS, failureMessage } from "./messages";

const NO_STORE = { "cache-control": "no-store" } as const;

interface Ref {
  tenantSlug: string;
  token: string;
}

async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    return body !== null && typeof body === "object" ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function refOf(body: Record<string, unknown> | null): Ref | null {
  if (!body || typeof body["tenantSlug"] !== "string" || typeof body["token"] !== "string") {
    return null;
  }
  return { tenantSlug: body["tenantSlug"], token: body["token"] };
}

const badInput = () =>
  Response.json(
    { ok: false, code: "INVALID_INPUT", message: "ข้อมูลที่ส่งมาไม่ถูกต้อง กรุณาโหลดหน้าใหม่แล้วลองอีกครั้ง" },
    { status: 400, headers: NO_STORE },
  );

/** เหตุผลของ policy ที่ใช้แสดง: อ่านจากสรุปนัดซึ่งรู้ cutoff ของร้านและสถานะนัด */
async function policyMessage(
  deps: HttpDeps,
  ref: Ref,
  action: "cancel" | "reschedule",
): Promise<string | undefined> {
  const s = await getBookingSummary(deps, ref);
  if (!s.ok) return undefined;
  const o = action === "cancel" ? s.summary.canCancel : s.summary.canReschedule;
  return o.ok ? undefined : o.message;
}

async function failure(deps: HttpDeps, ref: Ref, action: "cancel" | "reschedule", f: Failure) {
  const message = failureMessage(
    f,
    f.code === "CUTOFF_PASSED" || f.code === "LIMIT_REACHED" || f.code === "INVALID_STATUS"
      ? await policyMessage(deps, ref, action)
      : undefined,
  );
  return Response.json(
    { ...f, message },
    { status: FAILURE_STATUS[f.code] ?? 400, headers: NO_STORE },
  );
}

export async function handleManageAvailability(request: Request, deps: HttpDeps) {
  const blocked = limit(request, deps.limiters.manage, "manage");
  if (blocked) return blocked;
  const ref = refOf(await readBody(request));
  if (!ref) return badInput();
  const result = await getRescheduleAvailability(deps, ref);
  if (!result.ok) return failure(deps, ref, "reschedule", result);
  return Response.json(
    { ok: true, timezone: result.timezone, today: result.today, days: result.days },
    { headers: NO_STORE },
  );
}

export async function handleManageReschedule(request: Request, deps: HttpDeps) {
  const blocked = limit(request, deps.limiters.manage, "manage");
  if (blocked) return blocked;
  const body = await readBody(request);
  const ref = refOf(body);
  if (!ref || !body) return badInput();
  const result = await rescheduleBooking(
    deps,
    { by: "token", ...ref },
    {
      newStartsAt: body["newStartsAt"] as string,
      expectedVersion: body["expectedVersion"] as number,
    },
  );
  if (!result.ok) return failure(deps, ref, "reschedule", result);
  const { booking } = result;
  return Response.json(
    {
      ok: true,
      booking: {
        status: booking.status,
        startsAt: booking.startsAt,
        endsAt: booking.endsAt,
        version: booking.version,
      },
    },
    { headers: NO_STORE },
  );
}

export async function handleManageCancel(request: Request, deps: HttpDeps) {
  const blocked = limit(request, deps.limiters.manage, "manage");
  if (blocked) return blocked;
  const body = await readBody(request);
  const ref = refOf(body);
  if (!ref || !body) return badInput();
  const result = await cancelBooking(
    deps,
    { by: "token", ...ref },
    body["expectedVersion"] === undefined
      ? {}
      : { expectedVersion: body["expectedVersion"] as number },
  );
  if (!result.ok) return failure(deps, ref, "cancel", result);
  return Response.json({ ok: true, status: result.booking.status }, { headers: NO_STORE });
}

export async function handleManageLinkLine(request: Request, deps: HttpDeps) {
  const blocked = limit(request, deps.limiters.manage, "manage");
  if (blocked) return blocked;
  const ref = refOf(await readBody(request));
  if (!ref) return badInput();
  if (deps.lineMode !== "mock") {
    return Response.json(
      {
        ok: false,
        code: "LINE_MOCK_ONLY",
        message: "ปุ่มนี้เป็นการผูก LINE แบบจำลองและใช้ได้เฉพาะโหมดจำลอง การผูก LINE จริงยังไม่เปิดให้ใช้",
      },
      { status: 403, headers: NO_STORE },
    );
  }
  const result = await linkLineMock(deps, ref);
  if (!result.ok) return failure(deps, ref, "cancel", result);
  return Response.json({ ok: true, linked: true }, { headers: NO_STORE });
}

export async function handleManageCalendar(request: Request, deps: HttpDeps, ref: Ref) {
  const blocked = limit(request, deps.limiters.manage, "manage");
  if (blocked) return blocked;
  const result = await getBookingCalendar(deps, ref);
  if (!result.ok) return failure(deps, ref, "cancel", result);
  return new Response(result.ics, {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": `attachment; filename="${result.filename}"`,
      "cache-control": "no-store",
    },
  });
}
