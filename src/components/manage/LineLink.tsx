"use client";

import { CircleCheck, TriangleAlert } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/Button";

/** ผูก LINE แบบจำลอง (M5b): ตั้ง contactLineUserId ปลอม ไม่ส่งข้อความจริง LIFF จริงอยู่ใน M7b */
export function LineLink({
  tenantSlug,
  token,
  initiallyLinked,
}: {
  tenantSlug: string;
  token: string;
  initiallyLinked: boolean;
}) {
  const [linked, setLinked] = useState(initiallyLinked);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function link() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/manage/link-line", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tenantSlug, token }),
      });
      const body = (await res.json()) as { ok: boolean; message?: string };
      if (body.ok) setLinked(true);
      else setError(body.message ?? "ผูก LINE ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
    } catch {
      setError("เชื่อมต่อไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วกด “ผูก LINE (จำลอง)” อีกครั้ง");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="ผูก LINE" className="space-y-2">
      {linked ? (
        <p data-testid="line-status" className="flex items-start gap-2">
          <CircleCheck aria-hidden="true" size={20} className="text-success mt-1 shrink-0" />
          <span>
            <strong>ผูก LINE แล้ว (จำลอง)</strong> ต่อไปการแจ้งเตือนจะส่งทาง LINE ด้วย (โหมดจำลอง
            ไม่ได้ส่งข้อความจริง)
          </span>
        </p>
      ) : (
        <>
          <Button variant="secondary" onClick={() => void link()} disabled={busy}>
            ผูก LINE (จำลอง)
          </Button>
          <p className="text-ink-muted text-sm">
            รับการแจ้งเตือนนัดทาง LINE (การผูกจริงผ่าน LINE จะเปิดในภายหลัง)
          </p>
        </>
      )}
      {error ? (
        <p role="alert" className="text-danger flex items-start gap-2">
          <TriangleAlert aria-hidden="true" size={20} className="mt-1 shrink-0" />
          {error}
        </p>
      ) : null}
    </section>
  );
}
