"use client";

import { CalendarX } from "lucide-react";
import { useMemo, useState } from "react";

import { DayStrip } from "@/components/booking/DayStrip";
import {
  hasSlots,
  slotsFor,
  type DayDTO,
  type SlotChoiceDTO,
} from "@/components/booking/availability";
import { formatThaiTime } from "@/domain/time";

export interface PickedSlot {
  start: string;
  choice: SlotChoiceDTO;
}

/**
 * เลือกวัน + เวลาว่าง (ตัวเลือกเดียวกับฝั่งลูกค้า) ใช้ทั้งเลื่อนนัดและสร้างนัดแทนลูกค้า
 * `resourceId` = resource ที่ต้องการ ("ANY" = ทุกตัว) `hideStart` ซ่อนเวลาเดิมของนัดที่กำลังเลื่อน
 */
export function SlotPicker({
  days,
  today,
  resourceId,
  picked,
  onPick,
  hideStart,
}: {
  days: DayDTO[];
  today: string;
  resourceId: string;
  picked: PickedSlot | null;
  onPick: (slot: PickedSlot | null) => void;
  hideStart?: string;
}) {
  const [chosenDate, setChosenDate] = useState<string | null>(null);
  const date = useMemo(
    () => chosenDate ?? days.find((d) => hasSlots(d, resourceId))?.date ?? days[0]?.date ?? null,
    [chosenDate, days, resourceId],
  );
  const day = days.find((d) => d.date === date);
  const slots = day ? slotsFor(day, resourceId).filter((s) => s.start !== hideStart) : [];
  const nextFree = days.find((d) => d.date > (date ?? "") && hasSlots(d, resourceId));

  return (
    <div className="space-y-4">
      <DayStrip
        days={days}
        today={today}
        resourceId={resourceId}
        selected={date}
        onSelect={(d) => {
          setChosenDate(d);
          onPick(null);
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
            <button
              type="button"
              onClick={() => {
                setChosenDate(nextFree.date);
                onPick(null);
              }}
              className="min-h-hit-min border-hairline bg-canvas rounded-button border px-4 font-semibold"
            >
              ไปวันว่างถัดไป
            </button>
          ) : (
            <p className="text-ink-muted">ไม่มีเวลาว่างใน 14 วันข้างหน้า</p>
          )}
        </div>
      ) : (
        <ul aria-label="เวลาว่าง" className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {slots.map((slot) => {
            const on = picked?.start === slot.start;
            return (
              <li key={slot.start}>
                <button
                  type="button"
                  data-testid="slot"
                  aria-pressed={on}
                  onClick={() => onPick({ start: slot.start, choice: slot.choices[0]! })}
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
    </div>
  );
}
