import { formatBaht, formatDuration } from "@/domain/booking";
import { formatThaiDate, formatThaiTime } from "@/domain/time";
import type { BookingSummary } from "@/server/booking";

/** การ์ดรายละเอียดนัด (ไม่มีเบอร์โทรหรืออีเมล) */
export function BookingDetail({ s }: { s: BookingSummary }) {
  const rows: [string, string][] = [
    [
      "บริการ",
      [
        s.serviceName,
        ...s.options.map((o) => (o.kind === "VARIANT" ? `ขนาด ${o.label}` : o.label)),
      ].join(" · "),
    ],
    [s.resourceLabel, s.resourceName],
    ["วันที่", formatThaiDate(s.startsAt)],
    ["เวลา", `${formatThaiTime(s.startsAt)}–${formatThaiTime(s.endsAt)}`],
    ["ระยะเวลา", formatDuration(s.durationMin, s.slots > 1)],
    ...(s.totalPriceSatang === null
      ? []
      : ([["ราคา", formatBaht(Math.round(s.totalPriceSatang / 100))]] as [string, string][])),
    ["ผู้จอง", s.contactName],
    ...(s.customerNote ? ([["หมายเหตุ", s.customerNote]] as [string, string][]) : []),
  ];
  return (
    <section
      aria-label="รายละเอียดนัด"
      data-testid="booking-detail"
      className="bg-surface border-hairline rounded-card border px-4 py-2"
    >
      <dl>
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="border-hairline flex justify-between gap-4 border-b py-2 last:border-b-0"
          >
            <dt className="text-ink-muted shrink-0">{label}</dt>
            <dd className="text-right font-medium break-words">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
