import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BookingDetailView } from "@/components/admin/BookingDetailView";
import { StaffPage } from "@/components/admin/StaffPage";
import { getBookingDetail } from "@/server/admin";

export const metadata: Metadata = { title: "รายละเอียดนัด" };

export default async function BookingPage({
  params,
  searchParams,
}: PageProps<"/admin/bookings/[id]">) {
  const { id } = await params;
  const q = await searchParams;
  const done = Array.isArray(q["done"]) ? q["done"][0] : q["done"];
  return (
    <StaffPage active="calendar">
      {async ({ deps, ctx }) => {
        const r = await getBookingDetail(deps, ctx, id);
        if (!r.ok) notFound();
        return (
          <main className="mx-auto w-full max-w-3xl px-5 py-6">
            <BookingDetailView b={r.booking} events={r.events} done={done} />
          </main>
        );
      }}
    </StaffPage>
  );
}
