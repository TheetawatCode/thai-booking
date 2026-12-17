"use client";

import { formatDayChip } from "@/domain/time";

import { hasSlots, isClosed, type DayDTO } from "./availability";

/**
 * แถบเลือกวัน 14 วัน (เลื่อนแนวนอนบนมือถือ) แต่ละปุ่มบอกด้วยคำว่า "ว่าง" (มีเวลา) "ไม่ว่าง" (เปิดแต่เต็ม) หรือ "ปิด" (ปิดทั้งวัน) ไม่ใช้สีอย่างเดียว
 * data-has-slots ใช้ในเทสต์และหน้าร้านเพื่อรู้ว่าวันนั้นมีเวลาให้จองหรือไม่
 */
export function DayStrip({
  days,
  today,
  resourceId,
  selected,
  onSelect,
  variant = "card",
}: {
  days: DayDTO[];
  today: string;
  resourceId: string;
  selected: string | null;
  onSelect: (date: string) => void;
  variant?: "card" | "pill";
}) {
  return (
    <div role="group" aria-label="เลือกวัน" className="-mx-5 overflow-x-auto px-5 pb-2">
      <div className="flex gap-2">
        {days.map((day) => {
          const free = hasSlots(day, resourceId);
          const closed = !free && isClosed(day, resourceId);
          const isSelected = day.date === selected;
          const shape = variant === "pill" ? "rounded-pill" : "rounded-sm";
          const tone = isSelected
            ? "bg-brand text-on-brand border-brand"
            : "bg-surface text-ink border-hairline";
          return (
            <button
              key={day.date}
              type="button"
              data-testid="day-chip"
              data-date={day.date}
              data-has-slots={free ? "true" : "false"}
              data-closed={closed ? "true" : "false"}
              aria-pressed={isSelected}
              onClick={() => onSelect(day.date)}
              className={`min-h-hit-min min-w-hit-min ${shape} flex shrink-0 flex-col items-center justify-center border px-3 py-1 leading-tight ${tone}`}
            >
              <span className="text-base font-medium whitespace-nowrap">
                {formatDayChip(day.date, today)}
              </span>
              <span className="text-xs">{free ? "ว่าง" : closed ? "ปิด" : "ไม่ว่าง"}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
