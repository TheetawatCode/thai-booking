import { TriangleAlert } from "lucide-react";

import { Button } from "@/components/Button";
import { Skeleton } from "@/components/Skeleton";

/** loading state ของเวลาว่าง (Spec §10: skeleton) */
export function AvailabilityLoading({ rows = 4 }: { rows?: number }) {
  return (
    <div role="status" className="space-y-2">
      <span className="sr-only">กำลังโหลดเวลาว่าง</span>
      <Skeleton className="h-11" />
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-11" />
      ))}
    </div>
  );
}

/** error state: เครือข่ายล่ม บอกวิธีแก้และให้ลองใหม่ */
export function AvailabilityError({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="border-danger bg-danger-tint rounded-card space-y-3 border p-4">
      <p className="text-ink flex items-start gap-2 font-medium">
        <TriangleAlert aria-hidden="true" size={20} className="text-danger mt-1 shrink-0" />
        <span>โหลดเวลาว่างไม่สำเร็จ</span>
      </p>
      <p className="text-ink">ตรวจสอบอินเทอร์เน็ตของคุณ แล้วกด “ลองอีกครั้ง”</p>
      <Button variant="secondary" onClick={onRetry}>
        ลองอีกครั้ง
      </Button>
    </div>
  );
}
