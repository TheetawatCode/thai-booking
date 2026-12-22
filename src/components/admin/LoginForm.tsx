"use client";

import { CircleAlert, LogIn, ShieldCheck, UserRound } from "lucide-react";
import { useActionState } from "react";

import { demoLoginAction, loginAction, type FormState } from "@/app/admin/actions";

const INPUT =
  "min-h-hit-min w-full rounded-sm border border-hairline bg-surface px-3 py-2 text-base text-ink aria-[invalid=true]:border-danger";

export function LoginForm() {
  const [state, formAction, pending] = useActionState<FormState, FormData>(loginAction, {
    ok: false,
  });
  return (
    <div className="space-y-6">
      <form action={formAction} className="space-y-4" noValidate>
        {state.message ? (
          <p
            role="alert"
            className="border-danger bg-danger-tint text-danger rounded-card flex items-start gap-2 border p-3"
          >
            <CircleAlert aria-hidden="true" size={20} className="mt-1 shrink-0" />
            <span>{state.message}</span>
          </p>
        ) : null}
        <div className="space-y-1">
          <label htmlFor="email" className="block font-medium">
            อีเมล
          </label>
          <input
            id="email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="username"
            required
            className={INPUT}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="password" className="block font-medium">
            รหัสผ่าน
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className={INPUT}
          />
        </div>
        <button
          type="submit"
          disabled={pending}
          className="min-h-hit-min bg-brand text-on-brand rounded-button flex w-full items-center justify-center gap-2 px-5 font-semibold"
        >
          <LogIn aria-hidden="true" size={20} />
          {pending ? "กำลังเข้าสู่ระบบ…" : "เข้าสู่ระบบ"}
        </button>
      </form>

      <section aria-labelledby="demo-heading" className="border-hairline space-y-3 border-t pt-5">
        <h2 id="demo-heading" className="font-semibold">
          ทดลองใช้งานโดยไม่ต้องสมัคร
        </h2>
        <p className="text-ink-muted">บัญชีสาธิตเข้าถึงข้อมูลสมมติของร้านตัวอย่างทั้งสามร้าน</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <form action={demoLoginAction}>
            <input type="hidden" name="role" value="owner" />
            <button
              type="submit"
              className="min-h-hit-min bg-surface border-hairline text-ink rounded-button flex w-full items-center justify-center gap-2 border px-4 font-semibold"
            >
              <ShieldCheck aria-hidden="true" size={20} />
              เข้าใช้บัญชี Demo (เจ้าของร้าน)
            </button>
          </form>
          <form action={demoLoginAction}>
            <input type="hidden" name="role" value="staff" />
            <button
              type="submit"
              className="min-h-hit-min bg-surface border-hairline text-ink rounded-button flex w-full items-center justify-center gap-2 border px-4 font-semibold"
            >
              <UserRound aria-hidden="true" size={20} />
              เข้าใช้บัญชี Demo (พนักงาน)
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
