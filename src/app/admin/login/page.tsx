import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { LoginForm } from "@/components/admin/LoginForm";
import { getStaffSession } from "@/server/admin/session";

export const metadata: Metadata = { title: "เข้าสู่ระบบ" };

export default async function LoginPage() {
  if (await getStaffSession()) redirect("/admin");
  return (
    <main className="mx-auto w-full max-w-md space-y-6 px-5 py-10">
      <div className="space-y-2">
        <h1 className="font-display text-2xl font-semibold">เข้าสู่ระบบหลังบ้าน</h1>
        <p className="text-ink-muted">สำหรับเจ้าของร้านและพนักงานจัดการนัด</p>
      </div>
      <LoginForm />
    </main>
  );
}
