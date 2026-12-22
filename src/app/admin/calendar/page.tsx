import type { Metadata } from "next";

import { CalendarToolbar } from "@/components/admin/CalendarToolbar";
import { CalendarViews } from "@/components/admin/CalendarViews";
import { StaffPage } from "@/components/admin/StaffPage";
import { getCalendar } from "@/server/admin";

export const metadata: Metadata = { title: "ปฏิทิน" };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function CalendarPage({ searchParams }: PageProps<"/admin/calendar">) {
  const q = await searchParams;
  return (
    <StaffPage active="calendar">
      {async ({ deps, ctx }) => {
        const data = await getCalendar(deps, ctx, {
          ...(first(q["date"]) ? { date: first(q["date"])! } : {}),
          ...(first(q["view"]) ? { view: first(q["view"])! } : {}),
          ...(first(q["resource"]) ? { resourceId: first(q["resource"])! } : {}),
        });
        if (!data.ok) {
          return (
            <main className="mx-auto max-w-3xl px-5 py-8">
              <p role="alert">โหลดปฏิทินไม่สำเร็จ กรุณาโหลดหน้าใหม่อีกครั้ง</p>
            </main>
          );
        }
        return (
          <main className="mx-auto w-full max-w-7xl space-y-4 px-5 py-6">
            <h1 className="font-display text-2xl font-semibold">ปฏิทิน</h1>
            <CalendarToolbar
              state={{ date: data.date, view: data.view, resource: data.selectedResourceId }}
              today={data.today}
              tz={data.tenant.timezone}
              resources={data.resources}
            />
            <CalendarViews data={data} />
          </main>
        );
      }}
    </StaffPage>
  );
}
