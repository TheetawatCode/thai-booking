import type { Metadata } from "next";

import { StaffPage } from "@/components/admin/StaffPage";
import { WalkInForm } from "@/components/admin/WalkInForm";
import { getWalkInFormData } from "@/server/admin";

export const metadata: Metadata = { title: "สร้างนัดแทนลูกค้า" };

export default function NewBookingPage() {
  return (
    <StaffPage active="new">
      {async ({ deps, ctx }) => {
        const data = await getWalkInFormData(deps, ctx);
        return (
          <main className="mx-auto w-full max-w-3xl space-y-5 px-5 py-6">
            <div className="space-y-1">
              <h1 className="font-display text-2xl font-semibold">สร้างนัดแทนลูกค้า</h1>
              <p className="text-ink-muted">สำหรับลูกค้า walk-in หรือโทรมาจอง นัดที่สร้างที่นี่ยืนยันทันที</p>
            </div>
            {data.ok ? (
              data.services.length > 0 ? (
                <WalkInForm data={data} />
              ) : (
                <p className="bg-surface border-hairline rounded-card border p-4">
                  ร้านนี้ยังไม่มีบริการที่เปิดให้จอง
                </p>
              )
            ) : (
              <p role="alert">โหลดข้อมูลไม่สำเร็จ กรุณาโหลดหน้าใหม่อีกครั้ง</p>
            )}
          </main>
        );
      }}
    </StaffPage>
  );
}
