import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

import { shiftDate, weekOf, type CalendarView } from "@/domain/admin";
import { formatThaiDate, startOfDay, type DateKey } from "@/domain/time";

export interface CalendarLinkState {
  date: DateKey;
  view: CalendarView;
  resource?: string | null;
}

export function calendarHref({ date, view, resource }: CalendarLinkState): string {
  const q = new URLSearchParams({ date, view });
  if (resource) q.set("resource", resource);
  return `/admin/calendar?${q}`;
}

const NAV =
  "min-h-hit-min min-w-hit-min inline-flex items-center justify-center gap-1 rounded-button border px-3 font-medium";
/** สีของปุ่ม: เลือกอยู่ = สี brand ไม่เช่นนั้น = พื้น surface (ห้ามซ้อนสองชุดในปุ่มเดียว คลาสที่ชนกันตัดสินด้วยลำดับใน CSS) */
const ON = "bg-brand text-on-brand border-brand";
const OFF = "bg-surface text-ink border-hairline";

/** หัวปฏิทิน: ก่อนหน้า/วันนี้/ถัดไป, สลับรายวัน–รายสัปดาห์, เลือก resource (รายสัปดาห์) */
export function CalendarToolbar({
  state,
  today,
  tz,
  resources,
}: {
  state: CalendarLinkState;
  today: DateKey;
  tz: string;
  resources: { id: string; name: string }[];
}) {
  const step = state.view === "week" ? 7 : 1;
  const label =
    state.view === "week"
      ? (() => {
          const { days } = weekOf(state.date);
          return `${formatThaiDate(startOfDay(days[0]!, tz), { tz })} – ${formatThaiDate(startOfDay(days[6]!, tz), { tz })}`;
        })()
      : formatThaiDate(startOfDay(state.date, tz), { tz });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={calendarHref({ ...state, date: shiftDate(state.date, -step) })}
          className={`${NAV} ${OFF}`}
          aria-label={state.view === "week" ? "สัปดาห์ก่อนหน้า" : "วันก่อนหน้า"}
        >
          <ChevronLeft aria-hidden="true" size={20} />
        </Link>
        <Link href={calendarHref({ ...state, date: today })} className={`${NAV} ${OFF}`}>
          วันนี้
        </Link>
        <Link
          href={calendarHref({ ...state, date: shiftDate(state.date, step) })}
          className={`${NAV} ${OFF}`}
          aria-label={state.view === "week" ? "สัปดาห์ถัดไป" : "วันถัดไป"}
        >
          <ChevronRight aria-hidden="true" size={20} />
        </Link>
        <h2 className="text-lg font-semibold" data-testid="calendar-title">
          {label}
        </h2>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="มุมมองปฏิทิน" className="flex gap-2">
          {(["day", "week"] as const).map((v) => (
            <Link
              key={v}
              href={calendarHref({ ...state, view: v })}
              aria-current={state.view === v ? "page" : undefined}
              className={`${NAV} ${state.view === v ? ON : OFF}`}
            >
              {v === "day" ? "รายวัน" : "รายสัปดาห์"}
            </Link>
          ))}
        </div>
        {state.view === "week" && resources.length > 0 ? (
          <div role="group" aria-label="เลือกผู้ให้บริการ" className="flex flex-wrap gap-2">
            {resources.map((r) => (
              <Link
                key={r.id}
                href={calendarHref({ ...state, resource: r.id })}
                aria-current={state.resource === r.id ? "true" : undefined}
                className={`${NAV} ${state.resource === r.id ? ON : OFF}`}
              >
                {r.name}
              </Link>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
