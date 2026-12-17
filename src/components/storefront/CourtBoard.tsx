"use client";

import { useMemo, useState } from "react";

import { Button, ButtonLink } from "@/components/Button";
import { hasSlots, useAvailability, type DayDTO } from "@/components/booking/availability";
import { AvailabilityError, AvailabilityLoading } from "@/components/booking/AvailabilityFallback";
import { DayStrip } from "@/components/booking/DayStrip";
import {
  bookingQuote,
  formatBaht,
  formatDuration,
  tapGridCell,
  type GridSelection,
} from "@/domain/booking";
import { formatThaiDate, formatThaiTime } from "@/domain/time";

export interface CourtService {
  id: string;
  durationMin: number;
  priceSatang: number | null;
  slotStepMin: number | null;
  maxSlots: number | null;
}

type CellState = "free" | "taken" | "closed";

const CELL =
  "flex min-h-hit-min w-full items-center justify-center rounded-sm text-base font-medium";

/** C1 ตารางเวลา × คอร์ต: แตะช่องว่างติดกันเพื่อจองต่อเนื่อง (ตรรกะเลือกช่องอยู่ใน domain/booking/grid-select) */
export function CourtBoard({
  tenantSlug,
  service,
  courts,
  headline,
  subtitle,
}: {
  tenantSlug: string;
  service: CourtService;
  courts: { id: string; name: string }[];
  headline: string;
  subtitle: string;
}) {
  const { state, reload } = useAvailability(tenantSlug, service.id, []);
  const [picked, setPicked] = useState<string | null>(null);
  const [selection, setSelection] = useState<GridSelection | null>(null);
  const maxSlots = service.maxSlots ?? 1;

  const data = state.status === "ready" ? state.data : null;
  const day: DayDTO | undefined = data
    ? (data.days.find((d) => d.date === (picked ?? data.today)) ?? data.days[0])
    : undefined;

  // แถว = จุดเริ่มทุกชั่วโมงที่ร้านเปิดให้จอง (รวมที่เต็มแล้ว) ช่องว่างดูจากผลของ Time Engine
  const rows = useMemo(() => {
    if (!day) return [];
    return day.open.map((o) => {
      const slot = day.slots.find((s) => s.start === o.start);
      return { start: o.start, open: o.resourceIds, slot };
    });
  }, [day]);

  const canBook = (courtId: string, start: number, slots: number): boolean =>
    slots <= maxSlots &&
    !!rows[start]?.slot?.choices.some((c) => c.slots === slots && c.resourceIds.includes(courtId));

  function cellState(rowIndex: number, courtId: string): CellState {
    const row = rows[rowIndex];
    if (!row?.open.includes(courtId)) return "closed";
    return canBook(courtId, rowIndex, 1) ? "free" : "taken";
  }

  const chosen = selection ? rows[selection.startIndex] : undefined;
  const court = courts.find((c) => c.id === selection?.resourceId);
  const quote =
    selection &&
    bookingQuote(
      { ...service, mode: "MULTI_SLOT", priceSatang: service.priceSatang },
      [],
      selection.slots,
    );
  const start = chosen ? new Date(chosen.start) : null;
  const end = start && quote ? new Date(start.getTime() + quote.durationMin * 60_000) : null;
  const price =
    quote?.totalPriceSatang == null
      ? ""
      : ` · ${formatBaht(Math.round(quote.totalPriceSatang / 100))}`;
  const bookHref =
    selection && chosen && court
      ? `/${tenantSlug}/book?service=${service.id}&resource=${court.id}&start=${encodeURIComponent(chosen.start)}&slots=${selection.slots}`
      : null;

  return (
    <>
      <div className="px-5 pt-5">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-ink-muted text-sm">{subtitle}</p>
            <h1 className="font-display text-3xl leading-tight font-semibold">{headline}</h1>
          </div>
          {day ? (
            <p className="text-ink-muted shrink-0 text-sm">
              {formatThaiDate(new Date(`${day.date}T12:00:00+07:00`))}
            </p>
          ) : null}
        </div>
      </div>

      <div className="px-5 pt-4">
        {state.status === "error" ? (
          <AvailabilityError onRetry={reload} />
        ) : !data || !day ? (
          <AvailabilityLoading rows={6} />
        ) : (
          <>
            <DayStrip
              variant="pill"
              days={data.days}
              today={data.today}
              resourceId="ANY"
              selected={day.date}
              onSelect={(date) => {
                setPicked(date);
                setSelection(null);
              }}
            />
            {!hasSlots(day, "ANY") ? (
              <div
                data-testid="empty-day"
                className="bg-surface border-hairline rounded-card mt-3 space-y-3 border p-4"
              >
                <p className="font-medium">วันนี้คอร์ตเต็มหรือปิดแล้ว</p>
                {(() => {
                  const next = data.days.find((d) => d.date > day.date && hasSlots(d, "ANY"));
                  return next ? (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setPicked(next.date);
                        setSelection(null);
                      }}
                    >
                      ไปวันว่างถัดไป
                    </Button>
                  ) : null;
                })()}
              </div>
            ) : null}
            <table className="mt-3 w-full border-separate border-spacing-1.5">
              <caption className="sr-only">ตารางเวลาว่างของแต่ละคอร์ต</caption>
              <thead>
                <tr>
                  <th scope="col" className="w-14">
                    <span className="sr-only">เวลา</span>
                  </th>
                  {courts.map((c) => (
                    <th key={c.id} scope="col" className="text-ink-muted text-sm font-normal">
                      {c.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, rowIndex) => (
                  <tr key={row.start}>
                    <th scope="row" className="text-ink-muted text-sm font-normal">
                      {formatThaiTime(new Date(row.start))}
                    </th>
                    {courts.map((c) => {
                      const cs = cellState(rowIndex, c.id);
                      const time = formatThaiTime(new Date(row.start));
                      const stateWord = cs === "free" ? "ว่าง" : cs === "taken" ? "เต็ม" : "ปิด";
                      const inSelection =
                        selection?.resourceId === c.id &&
                        rowIndex >= selection.startIndex &&
                        rowIndex < selection.startIndex + selection.slots;
                      return (
                        <td key={c.id} className="p-0">
                          <button
                            type="button"
                            aria-pressed={cs === "free" ? inSelection : undefined}
                            disabled={cs !== "free"}
                            onClick={() =>
                              setSelection((current) =>
                                tapGridCell(
                                  current,
                                  { resourceId: c.id, index: rowIndex },
                                  canBook,
                                ),
                              )
                            }
                            className={`${CELL} ${
                              cs !== "free"
                                ? "bg-slot-taken text-on-slot-taken"
                                : inSelection
                                  ? "bg-accent text-on-accent ring-focus ring-offset-canvas font-semibold ring-2 ring-offset-2"
                                  : "bg-slot-free text-on-slot-free"
                            }`}
                          >
                            <span className="sr-only">
                              {c.name} เวลา {time}
                            </span>{" "}
                            {inSelection ? "เลือก" : stateWord}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-ink-muted mt-3 text-sm">
              แตะช่องว่างติดกันเพื่อจองได้สูงสุด {maxSlots} ชั่วโมง
            </p>
          </>
        )}
      </div>

      <div
        data-testid="sticky-bar"
        className="bg-surface border-hairline sticky bottom-0 mt-6 border-t"
      >
        <div data-testid="court-summary" className="flex items-center gap-3 px-5 pt-3 pb-5">
          <div className="flex-1">
            {court && start && end && quote ? (
              <>
                <p className="font-medium">
                  {court.name} · {formatThaiTime(start)}–{formatThaiTime(end)}
                </p>
                <p className="text-ink-muted text-sm">
                  {formatDuration(quote.durationMin, true)}
                  {price}
                </p>
              </>
            ) : (
              <p className="text-ink-muted">แตะช่องว่างเพื่อเลือกคอร์ตและเวลา</p>
            )}
          </div>
          {bookHref ? (
            <ButtonLink href={bookHref}>จองเลย</ButtonLink>
          ) : (
            <Button disabled>จองเลย</Button>
          )}
        </div>
      </div>
    </>
  );
}
