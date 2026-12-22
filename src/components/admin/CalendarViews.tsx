import Link from "next/link";

import {
  agendaOrder,
  blockPosition,
  dayGridRange,
  groupByResource,
  type GridRange,
} from "@/domain/admin";
import { formatThaiDate, formatThaiTime, startOfDay, type DateKey } from "@/domain/time";
import type { CalendarData, CalendarEntry } from "@/server/admin";

import { BookingCard } from "./BookingCard";
import { StatusBadge } from "@/components/StatusBadge";

/** ความสูงต่อชั่วโมงของตารางรายวัน (5.5rem = 88px: นัด 30 นาทีสูง 44px พอกดได้) */
const HOUR_REM = 5.5;

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p
      data-testid="calendar-empty"
      className="bg-surface border-hairline rounded-card border p-4 text-center"
    >
      {children}
    </p>
  );
}

function hourLabel(min: number): string {
  const h = Math.floor(min / 60) % 24;
  return `${String(h).padStart(2, "0")}:00`;
}

/** รายวัน (เดสก์ท็อป): คอลัมน์ตาม resource แกนเวลาแนวตั้ง */
function DayGrid({ data }: { data: CalendarData }) {
  const tz = data.tenant.timezone;
  const date = data.date;
  const range: GridRange = dayGridRange(date, data.hours, data.bookings);
  const hours = (range.endMin - range.startMin) / 60;
  const height = `${hours * HOUR_REM}rem`;
  const columns = groupByResource(
    data.bookings,
    data.resources.map((r) => r.id),
  );
  const nameOf = (id: string) =>
    data.resources.find((r) => r.id === id)?.name ??
    data.bookings.find((b) => b.resourceId === id)?.resourceName ??
    "";
  const marks: number[] = [];
  for (let m = Math.ceil(range.startMin / 60) * 60; m < range.endMin; m += 60) marks.push(m);

  return (
    <div data-testid="calendar-grid" className="hidden overflow-x-auto md:block">
      <div className="flex min-w-fit">
        <div className="w-14 shrink-0">
          <div className="h-11" aria-hidden="true" />
          <div className="relative" style={{ height }} aria-hidden="true">
            {marks.map((m) => (
              <span
                key={m}
                className="text-ink-muted absolute -translate-y-1/2 text-xs"
                style={{
                  top: `${((m - range.startMin) / (range.endMin - range.startMin)) * 100}%`,
                }}
              >
                {hourLabel(m)}
              </span>
            ))}
          </div>
        </div>
        {columns.map((col) => (
          <section
            key={col.resourceId}
            aria-label={`${data.tenant.resourceLabel} ${nameOf(col.resourceId)}`}
            className="border-hairline min-w-44 flex-1 border-l"
          >
            <h3 className="bg-surface border-hairline flex h-11 items-center justify-center border-b px-2 font-semibold">
              {nameOf(col.resourceId)}
            </h3>
            <div className="relative" style={{ height }}>
              {marks.map((m) => (
                <div
                  key={m}
                  aria-hidden="true"
                  className="border-hairline absolute inset-x-0 border-t"
                  style={{
                    top: `${((m - range.startMin) / (range.endMin - range.startMin)) * 100}%`,
                  }}
                />
              ))}
              {col.bookings.map((b) => {
                const pos = blockPosition(b, date, range);
                return (
                  <Link
                    key={b.id}
                    href={`/admin/bookings/${b.id}`}
                    data-testid="booking-block"
                    data-booking-id={b.id}
                    className="bg-brand-tint border-brand text-ink absolute inset-x-1 min-h-11 overflow-hidden rounded-sm border p-1 text-sm leading-snug"
                    style={{ top: `${pos.topPct}%`, height: `${pos.heightPct}%` }}
                  >
                    <span className="flex flex-wrap items-center gap-x-2">
                      <span className="font-semibold">
                        {formatThaiTime(b.startsAt, tz)}–{formatThaiTime(b.endsAt, tz)}
                      </span>
                      <StatusBadge status={b.status} />
                    </span>
                    <span className="block truncate">
                      {b.contactName} · {b.serviceName}
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

/** รายการเรียงตามเวลา: มือถือใช้ทั้งรายวันและรายสัปดาห์ (จัดกลุ่มตามวัน) */
function Agenda({ data, mobileOnly }: { data: CalendarData; mobileOnly: boolean }) {
  const tz = data.tenant.timezone;
  const byDay = new Map<DateKey, CalendarEntry[]>();
  for (const day of data.days) byDay.set(day, []);
  for (const b of agendaOrder(data.bookings)) byDay.get(b.date)?.push(b);
  const showResource = data.view === "day";
  return (
    <div data-testid="calendar-agenda" className={`space-y-5 ${mobileOnly ? "md:hidden" : ""}`}>
      {data.days.map((day) => {
        const items = byDay.get(day) ?? [];
        return (
          <section key={day} aria-label={formatThaiDate(startOfDay(day, tz), { tz })}>
            {data.view === "week" ? (
              <h3 className="mb-2 font-semibold">
                {formatThaiDate(startOfDay(day, tz), { tz })}
                {day === data.today ? " (วันนี้)" : ""}
              </h3>
            ) : null}
            {items.length === 0 ? (
              <Empty>{data.view === "week" ? "ไม่มีนัด" : "ไม่มีนัดในวันนี้"}</Empty>
            ) : (
              <ul className="space-y-2">
                {items.map((b) => (
                  <li key={b.id}>
                    <BookingCard b={b} tz={tz} showResource={showResource} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** รายสัปดาห์ (เดสก์ท็อป): 7 คอลัมน์ของ resource ที่เลือก */
function WeekColumns({ data }: { data: CalendarData }) {
  const tz = data.tenant.timezone;
  return (
    <div data-testid="calendar-week" className="hidden grid-cols-7 gap-2 md:grid">
      {data.days.map((day) => {
        const items = agendaOrder(data.bookings.filter((b) => b.date === day));
        return (
          <section
            key={day}
            aria-label={formatThaiDate(startOfDay(day, tz), { tz })}
            className="min-w-0 space-y-2"
          >
            <h3
              className={`rounded-sm px-2 py-1 text-center text-sm font-semibold ${
                day === data.today ? "bg-brand text-on-brand" : "bg-surface"
              }`}
            >
              {formatThaiDate(startOfDay(day, tz), { tz, weekday: true }).replace(/ \d{4}$/, "")}
            </h3>
            {items.length === 0 ? (
              <p className="text-ink-muted text-center text-sm">ไม่มีนัด</p>
            ) : (
              <ul className="space-y-2">
                {items.map((b) => (
                  <li key={b.id}>
                    <BookingCard b={b} tz={tz} showResource={false} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

export function CalendarViews({ data }: { data: CalendarData }) {
  if (data.view === "week") {
    return (
      <>
        <WeekColumns data={data} />
        <Agenda data={data} mobileOnly />
      </>
    );
  }
  return (
    <>
      {data.bookings.length === 0 ? <Empty>ไม่มีนัดในวันนี้</Empty> : null}
      {data.bookings.length > 0 ? <DayGrid data={data} /> : null}
      {data.bookings.length > 0 ? <Agenda data={data} mobileOnly /> : null}
    </>
  );
}
