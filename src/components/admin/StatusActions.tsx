"use client";

import { CircleAlert, CircleCheck } from "lucide-react";
import { useActionState, useState } from "react";

import { transitionAction, type FormState } from "@/app/admin/actions";
import { actionLabel, type ActionState } from "@/domain/admin";

const BASE =
  "min-h-hit-min rounded-button inline-flex items-center justify-center px-5 py-2 text-base font-semibold";

/** ปุ่มเปลี่ยนสถานะตามเครื่องสถานะ: ปุ่มที่กดไม่ได้ยังแสดงพร้อมเหตุผลเป็นข้อความ ยกเลิกต้องกดยืนยันอีกครั้ง */
export function StatusActions({
  bookingId,
  version,
  actions,
}: {
  bookingId: string;
  version: number;
  actions: ActionState[];
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(transitionAction, {
    ok: false,
  });
  const [confirmingCancel, setConfirmingCancel] = useState(false);

  if (actions.length === 0) {
    return (
      <p data-testid="no-actions" className="text-ink-muted">
        นัดนี้อยู่ในสถานะสุดท้ายแล้ว เปลี่ยนสถานะต่อไม่ได้
      </p>
    );
  }
  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="bookingId" value={bookingId} />
      <input type="hidden" name="expectedVersion" value={version} />
      <div className="flex flex-wrap gap-3">
        {actions
          .filter((a) => a.action !== "cancel")
          .map((a) =>
            a.enabled ? (
              <button
                key={a.action}
                type="submit"
                name="action"
                value={a.action}
                disabled={pending}
                className={`${BASE} ${a.action === "confirm" ? "bg-brand text-on-brand" : "border-hairline bg-surface text-ink border"}`}
              >
                {actionLabel(a.action)}
              </button>
            ) : (
              <span key={a.action} className="space-y-1">
                <button
                  type="button"
                  disabled
                  className={`${BASE} bg-slot-taken text-on-slot-taken cursor-not-allowed`}
                >
                  {actionLabel(a.action)}
                </button>
                <span className="text-ink-muted block text-sm">{a.reason}</span>
              </span>
            ),
          )}
        {actions.some((a) => a.action === "cancel" && a.enabled) ? (
          confirmingCancel ? (
            <>
              <button
                type="submit"
                name="action"
                value="cancel"
                disabled={pending}
                className={`${BASE} bg-danger text-on-brand`}
              >
                ยืนยันยกเลิกนัด
              </button>
              <button
                type="button"
                onClick={() => setConfirmingCancel(false)}
                className={`${BASE} border-hairline bg-surface text-ink border`}
              >
                ไม่ยกเลิก
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingCancel(true)}
              className={`${BASE} border-danger text-danger bg-surface border`}
            >
              ยกเลิกนัด
            </button>
          )
        ) : null}
      </div>
      {state.message ? (
        <p
          role={state.ok ? "status" : "alert"}
          data-testid="action-result"
          className={`rounded-card flex items-start gap-2 border p-3 ${
            state.ok
              ? "border-success bg-success-tint text-success"
              : "border-danger bg-danger-tint text-danger"
          }`}
        >
          {state.ok ? (
            <CircleCheck aria-hidden="true" size={20} className="mt-1 shrink-0" />
          ) : (
            <CircleAlert aria-hidden="true" size={20} className="mt-1 shrink-0" />
          )}
          <span>{state.message}</span>
        </p>
      ) : null}
    </form>
  );
}
