import { CalendarDays, CirclePlus, Clock, Inbox, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { BookingCard } from "@/components/admin/BookingCard";
import { StaffPage } from "@/components/admin/StaffPage";
import { ButtonLink } from "@/components/Button";
import { formatThaiDate, startOfDay } from "@/domain/time";
import { getDashboard } from "@/server/admin";

export const metadata: Metadata = { title: "ภาพรวม" };

function Stat({
  icon: Icon,
  label,
  value,
  href,
  testId,
}: {
  icon: typeof Clock;
  label: string;
  value: number;
  href: string;
  testId: string;
}) {
  return (
    <Link
      href={href}
      data-testid={testId}
      className="bg-surface border-hairline rounded-card min-h-hit-min flex items-center gap-3 border p-4"
    >
      <Icon aria-hidden="true" size={24} className="text-brand shrink-0" />
      <span>
        <span className="block text-2xl leading-tight font-semibold">{value}</span>
        <span className="text-ink-muted block text-sm">{label}</span>
      </span>
    </Link>
  );
}

export default function AdminHome() {
  return (
    <StaffPage active="dashboard">
      {async ({ deps, ctx }) => {
        const d = await getDashboard(deps, ctx);
        if (!d.ok) {
          return (
            <main className="mx-auto max-w-3xl space-y-3 px-5 py-8">
              <h1 className="font-display text-2xl font-semibold">ภาพรวม</h1>
              <p role="alert">โหลดข้อมูลไม่สำเร็จ กรุณาโหลดหน้าใหม่อีกครั้ง</p>
            </main>
          );
        }
        const tz = "Asia/Bangkok";
        return (
          <main className="mx-auto w-full max-w-4xl space-y-6 px-5 py-6">
            <div className="space-y-1">
              <h1 className="font-display text-2xl font-semibold">ภาพรวม {d.tenant.name}</h1>
              <p className="text-ink-muted">{formatThaiDate(startOfDay(d.today, tz), { tz })}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat
                icon={CalendarDays}
                label="นัดวันนี้"
                value={d.todayBookings.length}
                href="/admin/calendar"
                testId="stat-today"
              />
              <Stat
                icon={Clock}
                label="นัดรอยืนยัน"
                value={d.pendingCount}
                href="/admin/calendar"
                testId="stat-pending"
              />
              <Stat
                icon={TriangleAlert}
                label="งานแจ้งเตือนที่ล้มเหลว"
                value={d.failedJobs}
                href="/admin/inbox#failed"
                testId="stat-failed"
              />
            </div>
            <div className="flex flex-wrap gap-3">
              <ButtonLink href="/admin/bookings/new">
                <CirclePlus aria-hidden="true" size={20} />
                สร้างนัดแทนลูกค้า
              </ButtonLink>
              <ButtonLink href="/admin/inbox" variant="secondary">
                <Inbox aria-hidden="true" size={20} />
                กล่องข้อความจำลอง
              </ButtonLink>
            </div>
            <section aria-labelledby="today-heading" className="space-y-3">
              <h2 id="today-heading" className="text-lg font-semibold">
                นัดวันนี้
              </h2>
              {d.todayBookings.length === 0 ? (
                <p className="bg-surface border-hairline rounded-card border p-4">วันนี้ยังไม่มีนัด</p>
              ) : (
                <ul className="space-y-2">
                  {d.todayBookings.map((b) => (
                    <li key={b.id}>
                      <BookingCard b={b} tz={tz} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </main>
        );
      }}
    </StaffPage>
  );
}
