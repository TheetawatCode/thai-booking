import type { Metadata } from "next";
import { Suspense } from "react";

import { DemoBanner } from "@/components/DemoBanner";
import { Skeleton } from "@/components/Skeleton";

export const metadata: Metadata = {
  title: { default: "หลังบ้าน", template: "%s · หลังบ้าน thai-booking" },
  robots: { index: false, follow: false },
};

/**
 * หลังบ้านใช้ธีม admin ทั้งหมด (Navy Clinic) ทุกหน้าอ่านเซสชัน/คุกกี้ตอนมีคำขอ จึงอยู่ใต้ Suspense
 * (Cache Components ไม่ยอมให้ข้อมูลที่รู้ตอนคำขอบล็อกการ prerender)
 */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div data-theme="admin" className="bg-canvas text-ink font-body min-h-dvh">
      <DemoBanner />
      <Suspense
        fallback={
          <div className="mx-auto w-full max-w-3xl space-y-3 px-5 py-8" role="status">
            <span className="sr-only">กำลังโหลดหน้าหลังบ้าน</span>
            <Skeleton className="h-12" />
            <Skeleton className="h-48" />
          </div>
        }
      >
        {children}
      </Suspense>
    </div>
  );
}
