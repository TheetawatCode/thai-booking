import { Clock } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { Card } from "@/components/Card";
import { DemoBanner } from "@/components/DemoBanner";
import { Skeleton } from "@/components/Skeleton";
import { COMING_SOON, contentFor, tenantOrder } from "@/content/tenants";
import { getPrisma } from "@/server/db";
import { listTenants } from "@/server/tenant";

async function TenantCards() {
  const tenants = (await listTenants(getPrisma())).toSorted(
    (a, b) => tenantOrder(a.slug) - tenantOrder(b.slug),
  );
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {tenants.map((tenant) => (
        <li key={tenant.slug}>
          <Link href={`/${tenant.slug}`} className="rounded-card min-h-hit-min block h-full">
            <Card className="h-full">
              <h3 className="text-lg font-semibold">{tenant.name}</h3>
              <p className="text-ink-muted">{contentFor(tenant.slug).tagline}</p>
              <p className="text-ink mt-2 text-sm font-medium underline">ดูร้านตัวอย่าง</p>
            </Card>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function HomePage() {
  return (
    <>
      <DemoBanner />
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-8">
        <h1 className="text-3xl font-semibold">thai-booking</h1>
        <p className="text-ink-muted mt-2">
          แพลตฟอร์มจองคิวออนไลน์แบบหลายร้าน แต่ละร้านมีธีม บริการ และกฎการจองของตัวเอง{" "}
          <Link href="/about" className="text-ink underline">
            เกี่ยวกับโปรเจกต์
          </Link>
        </p>

        <h2 className="mt-8 mb-3 text-xl font-semibold">เลือกร้านตัวอย่าง</h2>
        <Suspense
          fallback={
            <div className="grid gap-3 sm:grid-cols-2">
              <Skeleton className="h-28" />
              <Skeleton className="h-28" />
              <Skeleton className="h-28" />
            </div>
          }
        >
          <TenantCards />
        </Suspense>

        <h2 className="mt-8 mb-3 text-xl font-semibold">ร้านที่จะเปิดในรอบถัดไป</h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {COMING_SOON.map((shop) => (
            <li key={shop.slug}>
              <Card className="flex items-center justify-between gap-3">
                <span className="text-ink-muted">{shop.name}</span>
                <span className="border-hairline text-ink rounded-pill inline-flex shrink-0 items-center gap-1 border px-3 py-1 text-xs leading-5 font-medium">
                  <Clock aria-hidden="true" size={16} />
                  เร็วๆ นี้
                </span>
              </Card>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
