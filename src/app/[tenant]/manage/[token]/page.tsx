/**
 * หน้าสรุปหลังจอง (M5a แบบง่าย อ่านอย่างเดียว) หน้าจัดการนัดเต็มรูปแบบ (ยกเลิก/เลื่อน/.ics/ผูก LINE) อยู่ใน M5b
 * token อยู่ใน URL เท่านั้น ห้าม log (CLAUDE.md กฎข้อ 5) และหน้านี้ไม่ให้ index (Spec §8)
 */
import { CalendarCheck } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ButtonLink } from "@/components/Button";
import { Skeleton } from "@/components/Skeleton";
import { StatusBadge } from "@/components/StatusBadge";
import { formatBaht, formatDuration } from "@/domain/booking";
import { formatThaiDate, formatThaiTime } from "@/domain/time";
import { getBookingSummary } from "@/server/booking";
import { systemClock } from "@/server/clock";
import { getPrisma } from "@/server/db";

export const metadata: Metadata = {
  title: "สรุปการจอง",
  robots: { index: false, follow: false },
};

const HEADINGS = {
  CONFIRMED: "จองสำเร็จ",
  PENDING: "รับคำขอจองแล้ว",
} as const;

async function Summary({ params }: { params: PageProps<"/[tenant]/manage/[token]">["params"] }) {
  const { tenant: slug, token } = await params;
  const result = await getBookingSummary(
    { prisma: getPrisma(), clock: systemClock },
    { tenantSlug: slug, token },
  );
  if (!result.ok && result.code === "NOT_FOUND") notFound();
  if (!result.ok) {
    return (
      <main className="mx-auto w-full max-w-3xl px-5 py-8">
        <h1 className="font-display text-2xl font-semibold">ลิงก์นี้หมดอายุแล้ว</h1>
        <p className="mt-3 mb-6">ลิงก์ดูนัดใช้ได้ถึง 7 วันหลังนัดจบ หากต้องการจองใหม่กดปุ่มด้านล่าง</p>
        <ButtonLink href={`/${slug}`}>กลับหน้าร้าน</ButtonLink>
      </main>
    );
  }

  const s = result.summary;
  const heading = (HEADINGS as Record<string, string>)[s.status] ?? "รายละเอียดนัด";
  const hours = s.slots > 1;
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
    ["ระยะเวลา", formatDuration(s.durationMin, hours)],
    ...(s.totalPriceSatang === null
      ? []
      : ([["ราคา", formatBaht(Math.round(s.totalPriceSatang / 100))]] as [string, string][])),
    ["ผู้จอง", s.contactName],
  ];

  return (
    <main className="mx-auto w-full max-w-3xl space-y-5 px-5 py-8">
      <div className="space-y-2">
        <h1 className="font-display flex items-center gap-2 text-2xl font-semibold">
          <CalendarCheck aria-hidden="true" size={28} className="shrink-0" />
          {heading}
        </h1>
        <p className="text-ink-muted">{s.tenantName}</p>
        <div data-testid="booking-status">
          <StatusBadge status={s.status} />
        </div>
      </div>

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
              <dd className="text-right font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <p className="text-ink-muted">
        เก็บลิงก์หน้านี้ไว้ได้ ระบบดู ยกเลิก และเลื่อนนัดแบบเต็มรูปแบบกำลังพัฒนา (ข้อมูลทั้งหมดเป็นข้อมูลสมมติ)
      </p>
      <ButtonLink variant="secondary" href={`/${slug}`}>
        กลับหน้าร้าน
      </ButtonLink>
    </main>
  );
}

export default function ManagePage({ params }: PageProps<"/[tenant]/manage/[token]">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-3xl space-y-3 px-5 py-8" role="status">
          <span className="sr-only">กำลังโหลดข้อมูลนัด</span>
          <Skeleton className="h-10" />
          <Skeleton className="h-40" />
        </div>
      }
    >
      <Summary params={params} />
    </Suspense>
  );
}
