import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ButtonLink } from "@/components/Button";
import { Skeleton } from "@/components/Skeleton";
import { Blocked } from "@/components/manage/Blocked";
import { BookingDetail } from "@/components/manage/BookingDetail";
import { ReschedulePicker } from "@/components/manage/ReschedulePicker";
import { getBookingSummary } from "@/server/booking";
import { systemClock } from "@/server/clock";
import { getPrisma } from "@/server/db";

export const metadata: Metadata = {
  title: "เลื่อนนัด",
  robots: { index: false, follow: false },
};

async function RescheduleView({
  params,
}: Pick<PageProps<"/[tenant]/manage/[token]/reschedule">, "params">) {
  const { tenant: slug, token } = await params;
  const result = await getBookingSummary(
    { prisma: getPrisma(), clock: systemClock },
    { tenantSlug: slug, token },
  );
  if (!result.ok && result.code === "NOT_FOUND") notFound();
  const back = `/${slug}/manage/${token}`;
  if (!result.ok) {
    return (
      <main className="mx-auto w-full max-w-3xl px-5 py-8">
        <h1 className="font-display text-2xl font-semibold">ลิงก์นี้หมดอายุแล้ว</h1>
        <p className="mt-3 mb-6">ลิงก์ใช้ได้ถึง 7 วันหลังนัดจบ</p>
        <ButtonLink href={`/${slug}`}>กลับหน้าร้าน</ButtonLink>
      </main>
    );
  }
  const s = result.summary;
  return (
    <main className="mx-auto w-full max-w-3xl space-y-5 px-5 py-8">
      <h1 className="font-display text-2xl font-semibold">เลื่อนนัด</h1>
      <p className="text-ink-muted">
        เลือกวันและเวลาใหม่ของ{s.resourceLabel}เดิม ({s.resourceName})
      </p>
      <BookingDetail s={s} />
      {s.canReschedule.ok ? (
        <ReschedulePicker
          tenantSlug={slug}
          token={token}
          version={s.version}
          currentStart={s.startsAt.toISOString()}
        />
      ) : (
        <Blocked
          testId="reschedule-blocked"
          title="เลื่อนนัดไม่ได้"
          message={s.canReschedule.message}
          phone={s.tenantPhone}
        />
      )}
      <Link href={back} className="text-ink min-h-hit-min inline-flex items-center underline">
        กลับไปหน้าจัดการนัด
      </Link>
    </main>
  );
}

export default function ReschedulePage(props: PageProps<"/[tenant]/manage/[token]/reschedule">) {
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
      <RescheduleView params={props.params} />
    </Suspense>
  );
}
