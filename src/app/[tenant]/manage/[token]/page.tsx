/**
 * หน้ายืนยันหลังจอง (?new=1) และหน้าจัดการนัด (ดู ยกเลิก เลื่อน) ที่ URL เดียวกันตาม Spec §8
 * token อยู่ใน URL เท่านั้น ห้าม log (CLAUDE.md กฎข้อ 5) หน้านี้ไม่ให้ index
 */
import { CalendarCheck, CircleCheck } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ButtonLink, buttonClasses } from "@/components/Button";
import { Skeleton } from "@/components/Skeleton";
import { StatusBadge } from "@/components/StatusBadge";
import { Blocked } from "@/components/manage/Blocked";
import { BookingDetail } from "@/components/manage/BookingDetail";
import { CancelAction } from "@/components/manage/CancelAction";
import { LineLink } from "@/components/manage/LineLink";
import { formatThaiDate, formatThaiTime } from "@/domain/time";
import { getBookingSummary } from "@/server/booking";
import { systemClock } from "@/server/clock";
import { getPrisma } from "@/server/db";

export const metadata: Metadata = {
  title: "จัดการนัด",
  robots: { index: false, follow: false },
};

const CONFIRM_HEADINGS = { CONFIRMED: "จองสำเร็จ", PENDING: "รับคำขอจองแล้ว" } as const;

async function ManageView({
  params,
  searchParams,
}: Pick<PageProps<"/[tenant]/manage/[token]">, "params" | "searchParams">) {
  const { tenant: slug, token } = await params;
  const query = await searchParams;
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
  const active = s.status === "PENDING" || s.status === "CONFIRMED";
  const isNew = query["new"] === "1" && active;
  const done = query["done"];
  const showCancelled = done === "cancelled" && s.status === "CANCELLED";
  const showRescheduled = done === "rescheduled" && active && s.rescheduleCount > 0;
  const base = `/${slug}/manage/${token}`;
  const heading = isNew
    ? ((CONFIRM_HEADINGS as Record<string, string>)[s.status] ?? "รายละเอียดนัด")
    : "จัดการนัด";

  return (
    <main className="mx-auto w-full max-w-3xl space-y-5 px-5 py-8">
      {showCancelled ? (
        <div
          role="status"
          data-testid="done-banner"
          className="border-success bg-success-tint rounded-card space-y-1 border p-4"
        >
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <CircleCheck aria-hidden="true" size={22} className="text-success shrink-0" />
            ยกเลิกนัดเรียบร้อยแล้ว
          </h2>
          <p>ร้านได้รับแจ้งแล้ว หากต้องการนัดใหม่ กดปุ่ม “จองใหม่” ด้านล่าง</p>
        </div>
      ) : null}
      {showRescheduled ? (
        <div
          role="status"
          data-testid="done-banner"
          className="border-success bg-success-tint rounded-card space-y-1 border p-4"
        >
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <CircleCheck aria-hidden="true" size={22} className="text-success shrink-0" />
            เลื่อนนัดเรียบร้อยแล้ว
          </h2>
          <p>
            เวลาใหม่ {formatThaiDate(s.startsAt)} · {formatThaiTime(s.startsAt)}{" "}
            ระบบปรับการเตือนนัดตามเวลาใหม่แล้ว
          </p>
        </div>
      ) : null}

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

      <BookingDetail s={s} />

      {isNew ? (
        <>
          <section data-testid="keep-link" className="space-y-2">
            <h2 className="text-lg font-semibold">เก็บลิงก์จัดการนัดไว้</h2>
            <p>
              เก็บลิงก์ของหน้านี้ไว้ (บุ๊กมาร์กหรือแคปหน้าจอ) ใช้ดู ยกเลิก หรือเลื่อนนัดได้ถึง 7 วันหลังนัดจบ
              ใครมีลิงก์นี้ก็จัดการนัดได้ จึงไม่ควรส่งต่อให้คนอื่น
            </p>
          </section>
          <div className="flex flex-wrap gap-3">
            <a href={`${base}/calendar.ics`} className={buttonClasses("secondary")}>
              เพิ่มลงปฏิทิน
            </a>
            <ButtonLink href={base}>จัดการนัดนี้</ButtonLink>
          </div>
          <LineLink tenantSlug={slug} token={token} initiallyLinked={s.lineLinked} />
        </>
      ) : active ? (
        <>
          <section aria-labelledby="actions" className="space-y-3">
            <h2 id="actions" className="text-lg font-semibold">
              เลื่อนหรือยกเลิกนัด
            </h2>
            {s.canReschedule.ok ? (
              <ButtonLink href={`${base}/reschedule`} className="w-full sm:w-auto">
                เลื่อนนัด
              </ButtonLink>
            ) : (
              <Blocked
                testId="reschedule-blocked"
                title="เลื่อนนัดไม่ได้"
                message={s.canReschedule.message}
              />
            )}
            {s.canCancel.ok ? (
              <CancelAction tenantSlug={slug} token={token} version={s.version} />
            ) : (
              <Blocked testId="cancel-blocked" title="ยกเลิกไม่ได้" message={s.canCancel.message} />
            )}
          </section>
          <a href={`${base}/calendar.ics`} className={buttonClasses("secondary")}>
            เพิ่มลงปฏิทิน
          </a>
        </>
      ) : (
        <>
          {!s.canCancel.ok ? (
            <Blocked testId="cancel-blocked" title="ยกเลิกไม่ได้" message={s.canCancel.message} />
          ) : null}
        </>
      )}

      <div className="flex flex-wrap gap-3">
        {s.status === "CANCELLED" ? <ButtonLink href={`/${slug}/book`}>จองใหม่</ButtonLink> : null}
        <ButtonLink variant="secondary" href={`/${slug}`}>
          กลับหน้าร้าน
        </ButtonLink>
      </div>
    </main>
  );
}

export default function ManagePage(props: PageProps<"/[tenant]/manage/[token]">) {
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
      <ManageView params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
