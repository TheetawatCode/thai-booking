import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BookingSummaryHeader } from "@/components/admin/BookingDetailView";
import { RescheduleForm } from "@/components/admin/RescheduleForm";
import { StaffPage } from "@/components/admin/StaffPage";
import { getBookingDetail, getStaffRescheduleAvailability } from "@/server/admin";
import { toDayDTOs } from "@/server/admin/dto";

export const metadata: Metadata = { title: "เลื่อนนัด" };

export default async function ReschedulePage({
  params,
}: PageProps<"/admin/bookings/[id]/reschedule">) {
  const { id } = await params;
  return (
    <StaffPage active="calendar">
      {async ({ deps, ctx }) => {
        const detail = await getBookingDetail(deps, ctx, id);
        if (!detail.ok) notFound();
        const b = detail.booking;
        const avail = b.canReschedule ? await getStaffRescheduleAvailability(deps, ctx, id) : null;
        return (
          <main className="mx-auto w-full max-w-3xl space-y-5 px-5 py-6">
            <h1 className="font-display text-2xl font-semibold">เลื่อนนัด</h1>
            <BookingSummaryHeader b={b} />
            <p className="text-ink-muted">
              เลือกวันและเวลาใหม่ของ{b.resourceLabel}เดิม ({b.resourceName}) พนักงานเลื่อนข้ามเวลา cutoff
              ของลูกค้าได้ แต่ชนนัดอื่นไม่ได้
            </p>
            {avail?.ok ? (
              <RescheduleForm
                bookingId={b.id}
                version={b.version}
                currentStart={b.startsAt.toISOString()}
                today={avail.today}
                days={toDayDTOs(avail.days)}
              />
            ) : (
              <p
                role="alert"
                data-testid="reschedule-blocked"
                className="border-warning bg-warning-tint rounded-card border p-4"
              >
                {b.rescheduleBlockedMessage ?? "โหลดเวลาว่างไม่สำเร็จ กรุณาโหลดหน้าใหม่"}
              </p>
            )}
            <p>
              <Link
                href={`/admin/bookings/${b.id}`}
                className="min-h-hit-min inline-flex items-center underline"
              >
                ← กลับไปรายละเอียดนัด
              </Link>
            </p>
          </main>
        );
      }}
    </StaffPage>
  );
}
