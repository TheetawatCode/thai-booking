"use client";

import { TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/Button";

/** ยกเลิกนัดแบบยืนยันสองขั้น สำเร็จแล้วไปหน้าเดิมพร้อม ?done=cancelled */
export function CancelAction({
  tenantSlug,
  token,
  version,
}: {
  tenantSlug: string;
  token: string;
  version: number;
}) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function cancel() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/manage/cancel", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tenantSlug, token, expectedVersion: version }),
      });
      const body = (await res.json()) as { ok: boolean; message?: string };
      if (body.ok) {
        router.replace(`/${tenantSlug}/manage/${token}?done=cancelled`);
        router.refresh();
        return;
      }
      setError(body.message ?? "ยกเลิกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
    } catch {
      setError("เชื่อมต่อไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วกดยืนยันอีกครั้ง");
    } finally {
      setBusy(false);
    }
  }

  if (!asking) {
    return (
      <Button variant="secondary" onClick={() => setAsking(true)}>
        ยกเลิกนัด
      </Button>
    );
  }
  return (
    <div
      data-testid="cancel-confirm"
      className="border-hairline bg-surface rounded-card space-y-3 border p-4"
    >
      <p className="font-semibold">ยกเลิกนัดนี้ใช่ไหม</p>
      <p>เมื่อยกเลิกแล้วย้อนกลับไม่ได้ หากต้องการนัดใหม่ต้องจองอีกครั้ง</p>
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => void cancel()} disabled={busy}>
          {busy ? "กำลังยกเลิก…" : "ยืนยันยกเลิกนัด"}
        </Button>
        <Button variant="secondary" onClick={() => setAsking(false)} disabled={busy}>
          ไม่ยกเลิก
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-danger flex items-start gap-2">
          <TriangleAlert aria-hidden="true" size={20} className="mt-1 shrink-0" />
          {error}
        </p>
      ) : null}
    </div>
  );
}
