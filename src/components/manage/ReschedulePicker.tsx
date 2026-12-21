"use client";

import { CalendarX, CircleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/Button";
import { AvailabilityError, AvailabilityLoading } from "@/components/booking/AvailabilityFallback";
import { DayStrip } from "@/components/booking/DayStrip";
import { hasSlots, slotsFor, type AvailabilityDTO } from "@/components/booking/availability";
import { formatThaiDate, formatThaiTime } from "@/domain/time";

type State =
  { status: "loading" } | { status: "error" } | { status: "ready"; data: AvailabilityDTO };

interface Alt {
  startsAt: string;
  endsAt: string;
}

/** เลือกเวลาใหม่ของ resource เดิม (ตัวเลือกวันเวลาเดียวกับหน้าจอง) แล้วยืนยันเลื่อนนัด */
export function ReschedulePicker({
  tenantSlug,
  token,
  version,
  currentStart,
}: {
  tenantSlug: string;
  token: string;
  version: number;
  currentStart: string;
}) {
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<State>({ status: "loading" });
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const [start, setStart] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ message: string; alternatives: Alt[] } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/manage/availability", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tenantSlug, token }),
      signal: controller.signal,
      cache: "no-store",
    })
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
        return res.json() as Promise<AvailabilityDTO>;
      })
      .then((data) => setState({ status: "ready", data }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, [tenantSlug, token, attempt]);

  const data = state.status === "ready" ? state.data : null;
  const date = useMemo(() => {
    if (!data) return null;
    if (pickedDate) return pickedDate;
    return data.days.find((d) => hasSlots(d, "ANY"))?.date ?? data.days[0]?.date ?? null;
  }, [data, pickedDate]);
  const day = data?.days.find((d) => d.date === date);
  // ไม่เสนอเวลาเดิมของนัดนี้ซ้ำ
  const slots = day ? slotsFor(day, "ANY").filter((s) => s.start !== currentStart) : [];

  async function submit(newStartsAt: string) {
    setBusy(true);
    setProblem(null);
    try {
      const res = await fetch("/api/manage/reschedule", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tenantSlug, token, newStartsAt, expectedVersion: version }),
      });
      const body = (await res.json()) as {
        ok: boolean;
        message?: string;
        code?: string;
        alternatives?: Alt[];
      };
      if (body.ok) {
        router.replace(`/${tenantSlug}/manage/${token}?done=rescheduled`);
        router.refresh();
        return;
      }
      if (body.code === "SLOT_TAKEN") setAttempt((n) => n + 1);
      setProblem({
        message: body.message ?? "เลื่อนนัดไม่สำเร็จ กรุณาลองใหม่อีกครั้ง",
        alternatives: body.code === "SLOT_TAKEN" ? (body.alternatives ?? []) : [],
      });
      if (body.code === "SLOT_TAKEN") setStart(null);
    } catch {
      setProblem({
        message: "เชื่อมต่อไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วกด “ยืนยันเลื่อนนัด” อีกครั้ง",
        alternatives: [],
      });
    } finally {
      setBusy(false);
    }
  }

  if (state.status === "loading") return <AvailabilityLoading />;
  if (state.status === "error") {
    return (
      <AvailabilityError
        onRetry={() => {
          setState({ status: "loading" });
          setAttempt((n) => n + 1);
        }}
      />
    );
  }

  const nextFree = state.data.days.find((d) => d.date > (date ?? "") && hasSlots(d, "ANY"));
  const startDate = start ? new Date(start) : null;

  return (
    <div className="space-y-4">
      <DayStrip
        days={state.data.days}
        today={state.data.today}
        resourceId="ANY"
        selected={date}
        onSelect={(d) => {
          setPickedDate(d);
          setStart(null);
        }}
      />
      {slots.length === 0 ? (
        <div
          data-testid="empty-day"
          className="bg-surface border-hairline rounded-card space-y-3 border p-4"
        >
          <p className="flex items-center gap-2 font-medium">
            <CalendarX aria-hidden="true" size={20} className="shrink-0" />
            ไม่มีเวลาว่างในวันนี้
          </p>
          {nextFree ? (
            <Button
              variant="secondary"
              onClick={() => {
                setPickedDate(nextFree.date);
                setStart(null);
              }}
            >
              ไปวันว่างถัดไป
            </Button>
          ) : (
            <p className="text-ink-muted">ไม่มีเวลาว่างใน 14 วันข้างหน้า กรุณาติดต่อร้าน</p>
          )}
        </div>
      ) : (
        <ul aria-label="เวลาว่าง" className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {slots.map((slot) => {
            const on = slot.start === start;
            return (
              <li key={slot.start}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => setStart(slot.start)}
                  className={`min-h-hit-min w-full rounded-sm border px-2 text-base font-medium ${
                    on
                      ? "bg-brand text-on-brand border-brand"
                      : "bg-slot-free text-on-slot-free border-hairline"
                  }`}
                >
                  {formatThaiTime(new Date(slot.start))}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {problem ? (
        <div
          role="alert"
          className="border-warning bg-warning-tint rounded-card space-y-3 border p-4"
        >
          <p className="flex items-start gap-2 font-medium">
            <CircleAlert aria-hidden="true" size={20} className="text-warning mt-1 shrink-0" />
            <span>{problem.message}</span>
          </p>
          {problem.alternatives.length > 0 ? (
            <ul data-testid="alternatives" className="space-y-2">
              {problem.alternatives.map((alt) => {
                const s = new Date(alt.startsAt);
                return (
                  <li key={alt.startsAt}>
                    <Button
                      variant="secondary"
                      className="w-full"
                      onClick={() => void submit(alt.startsAt)}
                      disabled={busy}
                    >
                      {`${formatThaiDate(s)} · ${formatThaiTime(s)}–${formatThaiTime(new Date(alt.endsAt))}`}
                    </Button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      ) : null}

      <div
        data-testid="reschedule-summary"
        className="bg-surface border-hairline rounded-card border p-4"
      >
        {startDate ? (
          <p>
            เวลาใหม่:{" "}
            <strong>
              {formatThaiDate(startDate)} · {formatThaiTime(startDate)}
            </strong>
          </p>
        ) : (
          <p className="text-ink-muted">เลือกวันและเวลาใหม่ก่อนจึงจะยืนยันได้</p>
        )}
      </div>
      <Button
        className="w-full"
        disabled={!start || busy}
        onClick={() => start && void submit(start)}
      >
        {busy ? "กำลังเลื่อนนัด…" : "ยืนยันเลื่อนนัด"}
      </Button>
    </div>
  );
}
