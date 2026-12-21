import { bookingQuote, formatBaht, formatDuration } from "@/domain/booking";
import { formatThaiDate, formatThaiTime } from "@/domain/time";

import type { FlowOption, FlowService } from "./flow-types";

export interface SummaryData {
  service: FlowService | undefined;
  options: FlowOption[];
  resourceLabel: string;
  /** ชื่อ resource, "ไม่ระบุ" หรือ null = ยังไม่เลือก */
  resourceName: string | null;
  start: string | null;
  slots: number;
  contactName?: string;
  contactPhone?: string;
  contactNote?: string;
  /** เวลาที่เลือกไว้ถูกจองไปแล้ว: แสดง "เลือกเวลาใหม่" แทนเวลาเดิม */
  timeTaken?: boolean;
}

export function quoteOf(data: Pick<SummaryData, "service" | "options" | "slots">) {
  if (!data.service) return null;
  return bookingQuote(data.service, data.options, data.slots);
}

export function optionName(option: Pick<FlowOption, "label" | "kind">): string {
  return option.kind === "VARIANT" ? `ขนาด ${option.label}` : option.label;
}

const ROW = "flex justify-between gap-4 border-b border-hairline py-2 last:border-b-0";

/** สรุปนัดที่กำลังจอง (ราคาและระยะเวลาคำนวณจาก domain ตัวเดียวกับที่เก็บ snapshot ฝั่งเซิร์ฟเวอร์) */
export function BookingSummaryCard({ data }: { data: SummaryData }) {
  const quote = quoteOf(data);
  const start = data.start ? new Date(data.start) : null;
  const end = start && quote ? new Date(start.getTime() + quote.durationMin * 60_000) : null;
  const hours = data.service?.mode === "MULTI_SLOT";
  const rows: [string, string][] = [];
  if (data.service) {
    const extras = data.options.map(optionName);
    rows.push(["บริการ", [data.service.name, ...extras].join(" · ")]);
  }
  if (data.resourceName) rows.push([data.resourceLabel, data.resourceName]);
  if (data.timeTaken) {
    rows.push(["วันและเวลา", "เลือกเวลาใหม่"]);
  } else if (start && end) {
    rows.push([
      "วันและเวลา",
      `${formatThaiDate(start)} · ${formatThaiTime(start)}–${formatThaiTime(end)}`,
    ]);
  }
  if (quote && start && !data.timeTaken)
    rows.push(["ระยะเวลา", formatDuration(quote.durationMin, hours)]);
  if (quote?.totalPriceSatang != null) {
    rows.push(["ราคา", formatBaht(Math.round(quote.totalPriceSatang / 100))]);
  }
  if (data.contactName) rows.push(["ผู้จอง", data.contactName]);
  if (data.contactPhone) rows.push(["เบอร์โทรศัพท์", data.contactPhone]);
  if (data.contactNote) rows.push(["หมายเหตุ", data.contactNote]);
  if (rows.length === 0) return null;

  return (
    <section
      aria-label="สรุปการจอง"
      data-testid="booking-summary"
      className="bg-surface border-hairline rounded-card border px-4 py-2"
    >
      <dl>
        {rows.map(([label, value]) => (
          <div key={label} className={ROW}>
            <dt className="text-ink-muted shrink-0">{label}</dt>
            <dd className="text-right font-medium">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
