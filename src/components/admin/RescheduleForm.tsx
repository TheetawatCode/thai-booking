"use client";

import { CircleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { rescheduleAction, type ActionFailure } from "@/app/admin/actions";
import { formatThaiDate, formatThaiTime } from "@/domain/time";
import type { DayDTO } from "@/server/admin/dto";

import { SlotPicker, type PickedSlot } from "./SlotPicker";

/** เลือกเวลาใหม่ของ resource เดิมแล้วเลื่อนนัด (ข้าม cutoff ได้ แต่ชนนัดอื่นไม่ได้: SLOT_TAKEN) */
export function RescheduleForm({
  bookingId,
  version,
  currentStart,
  today,
  days,
}: {
  bookingId: string;
  version: number;
  currentStart: string;
  today: string;
  days: DayDTO[];
}) {
  const router = useRouter();
  const [picked, setPicked] = useState<PickedSlot | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ActionFailure | null>(null);

  async function submit(startsAt: string) {
    setBusy(true);
    setProblem(null);
    try {
      const r = await rescheduleAction(bookingId, startsAt, version);
      if (r.ok) {
        router.replace(`/admin/bookings/${bookingId}?done=rescheduled`);
        router.refresh();
        return;
      }
      setProblem(r);
      setPicked(null);
      router.refresh(); // โหลดเวลาว่างและ version ล่าสุด
    } catch {
      setProblem({
        ok: false,
        code: "NETWORK",
        message: "เชื่อมต่อไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วกด “ยืนยันเลื่อนนัด” อีกครั้ง",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <SlotPicker
        days={days}
        today={today}
        resourceId="ANY"
        picked={picked}
        onPick={setPicked}
        hideStart={currentStart}
      />
      {problem ? (
        <div
          role="alert"
          className="border-warning bg-warning-tint rounded-card space-y-3 border p-4"
        >
          <p className="flex items-start gap-2 font-medium">
            <CircleAlert aria-hidden="true" size={20} className="text-warning mt-1 shrink-0" />
            <span>{problem.message}</span>
          </p>
          {problem.alternatives?.length ? (
            <ul data-testid="alternatives" className="space-y-2">
              {problem.alternatives.map((alt) => {
                const s = new Date(alt.startsAt);
                return (
                  <li key={alt.startsAt}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void submit(alt.startsAt)}
                      className="min-h-hit-min border-hairline bg-canvas rounded-button w-full border px-4 font-semibold"
                    >
                      เลื่อนไป {formatThaiDate(s)} {formatThaiTime(s)}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      ) : null}
      {picked ? (
        <div
          data-testid="reschedule-summary"
          className="bg-surface border-hairline rounded-card flex flex-wrap items-center justify-between gap-3 border p-4"
        >
          <p>
            เวลาใหม่:{" "}
            <strong>
              {formatThaiDate(new Date(picked.start))} {formatThaiTime(new Date(picked.start))}
            </strong>
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void submit(picked.start)}
            className="min-h-hit-min bg-brand text-on-brand rounded-button px-5 font-semibold"
          >
            {busy ? "กำลังเลื่อนนัด…" : "ยืนยันเลื่อนนัด"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
