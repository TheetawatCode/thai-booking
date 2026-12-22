import { History, Mail, MessageCircle, Phone, StickyNote } from "lucide-react";
import Link from "next/link";

import { StatusBadge } from "@/components/StatusBadge";
import { StatusActions } from "@/components/admin/StatusActions";
import { ButtonLink } from "@/components/Button";
import { describeEvent, formatPhoneTh } from "@/domain/admin";
import { formatBaht } from "@/domain/booking";
import { formatThaiDate, formatThaiTime } from "@/domain/time";
import type { BookingDetail, BookingEventView } from "@/server/admin";

function Section({
  title,
  icon: Icon,
  children,
  testId,
}: {
  title: string;
  icon?: typeof History;
  children: React.ReactNode;
  testId?: string;
}) {
  return (
    <section
      data-testid={testId}
      className="bg-surface border-hairline rounded-card space-y-2 border p-4"
    >
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        {Icon ? <Icon aria-hidden="true" size={20} className="text-brand shrink-0" /> : null}
        {title}
      </h2>
      {children}
    </section>
  );
}

export function BookingSummaryHeader({ b }: { b: BookingDetail }) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-2xl font-semibold">{b.serviceName}</h1>
        <span data-testid="booking-status">
          <StatusBadge status={b.status} />
        </span>
      </div>
      <p className="text-lg" data-testid="booking-when">
        {formatThaiDate(b.startsAt)} · {formatThaiTime(b.startsAt)}–{formatThaiTime(b.endsAt)}
      </p>
      <p className="text-ink-muted">
        {b.resourceLabel} {b.resourceName} · {b.durationMin} นาที
        {b.totalPriceSatang === null ? "" : ` · ${formatBaht(b.totalPriceSatang / 100)}`}
        {b.optionLabels.length ? ` · ${b.optionLabels.join(", ")}` : ""}
      </p>
    </div>
  );
}

export function BookingDetailView({
  b,
  events,
  done,
}: {
  b: BookingDetail;
  events: BookingEventView[];
  done?: string | undefined;
}) {
  return (
    <div className="space-y-4">
      {done === "rescheduled" ? (
        <p
          role="status"
          data-testid="done-banner"
          className="border-success bg-success-tint text-success rounded-card border p-3 font-medium"
        >
          เลื่อนนัดเรียบร้อยแล้ว และระบบสร้างงานแจ้งเตือนนัดใหม่ให้ลูกค้าแล้ว
        </p>
      ) : null}
      {done === "created" ? (
        <p
          role="status"
          data-testid="done-banner"
          className="border-success bg-success-tint text-success rounded-card border p-3 font-medium"
        >
          สร้างนัดเรียบร้อยแล้ว
        </p>
      ) : null}
      <BookingSummaryHeader b={b} />

      <Section title="เปลี่ยนสถานะและเลื่อนนัด" testId="booking-actions">
        <StatusActions bookingId={b.id} version={b.version} actions={b.actions} />
        <div className="pt-2">
          {b.canReschedule ? (
            <ButtonLink href={`/admin/bookings/${b.id}/reschedule`} variant="secondary">
              เลื่อนนัด
            </ButtonLink>
          ) : (
            <p data-testid="reschedule-blocked" className="text-ink-muted">
              {b.rescheduleBlockedMessage}
            </p>
          )}
          <p className="text-ink-muted mt-2 text-sm">
            พนักงานเลื่อนนัดข้ามเวลา cutoff ของลูกค้าได้ แต่ชนนัดอื่นไม่ได้
            {b.rescheduleCount > 0 ? ` (เลื่อนไปแล้ว ${b.rescheduleCount} ครั้ง)` : ""}
          </p>
        </div>
      </Section>

      <Section title="ข้อมูลติดต่อ" testId="booking-contact">
        <dl className="space-y-2">
          <div>
            <dt className="text-ink-muted text-sm">ชื่อ</dt>
            <dd>{b.contactName}</dd>
          </div>
          <div>
            <dt className="text-ink-muted text-sm">เบอร์โทรศัพท์</dt>
            <dd>
              <a
                href={`tel:${b.contactPhone}`}
                className="min-h-hit-min inline-flex items-center gap-2 underline"
              >
                <Phone aria-hidden="true" size={16} />
                {formatPhoneTh(b.contactPhone)}
              </a>
            </dd>
          </div>
          <div>
            <dt className="text-ink-muted text-sm">อีเมล</dt>
            <dd className="flex items-center gap-2">
              <Mail aria-hidden="true" size={16} />
              {b.contactEmail ?? "ไม่ได้ระบุ (ลูกค้าจะไม่ได้รับอีเมลแจ้งเตือน)"}
            </dd>
          </div>
          <div>
            <dt className="text-ink-muted text-sm">LINE</dt>
            <dd className="flex items-center gap-2">
              <MessageCircle aria-hidden="true" size={16} />
              {b.lineLinked ? "ผูก LINE แล้ว" : "ยังไม่ผูก LINE"}
            </dd>
          </div>
          <div>
            <dt className="text-ink-muted text-sm">สร้างโดย</dt>
            <dd>{b.createdVia === "ADMIN" ? "พนักงาน (walk-in หรือโทรมาจอง)" : "ลูกค้าจองออนไลน์"}</dd>
          </div>
        </dl>
      </Section>

      <Section title="หมายเหตุของลูกค้า" icon={StickyNote} testId="booking-note">
        {b.customerNote ? (
          <p className="break-words whitespace-pre-wrap">{b.customerNote}</p>
        ) : (
          <p className="text-ink-muted">ลูกค้าไม่ได้ใส่หมายเหตุ</p>
        )}
      </Section>

      <Section title="ประวัติการเปลี่ยนแปลง" icon={History} testId="booking-history">
        <ol className="space-y-3">
          {events.map((e) => {
            const d = describeEvent(e);
            return (
              <li key={e.id} data-testid="history-item" className="space-y-0.5">
                <p className="font-medium">{d.title}</p>
                {d.detail ? <p>{d.detail}</p> : null}
                <p className="text-ink-muted text-sm">
                  โดย{d.actor} · {formatThaiDate(e.at)} {formatThaiTime(e.at)}
                </p>
              </li>
            );
          })}
        </ol>
      </Section>

      <p>
        <Link href="/admin/calendar" className="min-h-hit-min inline-flex items-center underline">
          ← กลับไปปฏิทิน
        </Link>
      </p>
    </div>
  );
}
