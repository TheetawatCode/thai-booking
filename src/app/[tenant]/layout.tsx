import { notFound } from "next/navigation";
import { Suspense } from "react";

import { DemoBanner } from "@/components/DemoBanner";
import { Skeleton } from "@/components/Skeleton";
import { resolveThemeId } from "@/domain/theme";

import { loadTenant } from "./load-tenant";

async function ThemedShell({
  params,
  children,
}: {
  params: LayoutProps<"/[tenant]">["params"];
  children: React.ReactNode;
}) {
  const { tenant: slug } = await params;
  const tenant = await loadTenant(slug);
  if (!tenant) notFound();
  return (
    <div
      data-theme={resolveThemeId(tenant.themeKey)}
      data-testid="tenant-root"
      className="bg-canvas text-ink font-body min-h-dvh"
    >
      <DemoBanner />
      {children}
    </div>
  );
}

export default function TenantLayout({ children, params }: LayoutProps<"/[tenant]">) {
  return (
    <Suspense
      fallback={
        <>
          <DemoBanner />
          <div className="mx-auto w-full max-w-3xl space-y-3 px-5 py-8" role="status">
            <span className="sr-only">กำลังโหลดหน้าร้าน</span>
            <Skeleton className="h-48" />
            <Skeleton className="h-24" />
          </div>
        </>
      }
    >
      <ThemedShell params={params}>{children}</ThemedShell>
    </Suspense>
  );
}
