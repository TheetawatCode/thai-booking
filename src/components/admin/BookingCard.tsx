import Link from "next/link";

import { StatusBadge } from "@/components/StatusBadge";
import { formatThaiTime } from "@/domain/time";
import type { CalendarEntry } from "@/server/admin";

/** การ์ดนัดในรายการ (มือถือ) และในตารางสัปดาห์ ทั้งก้อนกดได้ พื้นที่กด ≥ 44px */
export function BookingCard({
  b,
  tz,
  showResource = true,
}: {
  b: CalendarEntry;
  tz: string;
  showResource?: boolean;
}) {
  return (
    <Link
      href={`/admin/bookings/${b.id}`}
      data-testid="booking-card"
      data-booking-id={b.id}
      className="bg-surface border-hairline rounded-card min-h-hit-min block space-y-1 border p-3"
    >
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold">
          {formatThaiTime(b.startsAt, tz)}–{formatThaiTime(b.endsAt, tz)}
        </span>
        <StatusBadge status={b.status} />
      </span>
      <span className="block">{b.contactName}</span>
      <span className="text-ink-muted block text-sm">
        {b.serviceName}
        {showResource ? ` · ${b.resourceName}` : ""}
      </span>
    </Link>
  );
}
