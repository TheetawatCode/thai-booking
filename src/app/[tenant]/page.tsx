import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Skeleton } from "@/components/Skeleton";
import { CourtBoard } from "@/components/storefront/CourtBoard";
import { GenericStorefront } from "@/components/storefront/GenericStorefront";
import { PetStorefront } from "@/components/storefront/PetStorefront";
import { SalonStorefront } from "@/components/storefront/SalonStorefront";
import { contentFor } from "@/content/tenants";
import { resolveThemeId } from "@/domain/theme";
import { getEarliestByResource } from "@/server/booking";
import { systemClock } from "@/server/clock";
import { getPrisma } from "@/server/db";
import { getOpeningLabel, listResources, listServices } from "@/server/tenant";

import { loadTenant } from "./load-tenant";

async function Storefront({ params }: { params: PageProps<"/[tenant]">["params"] }) {
  const { tenant: slug } = await params;
  const tenant = await loadTenant(slug);
  if (!tenant) notFound();
  const prisma = getPrisma();
  const [services, resources] = await Promise.all([
    listServices(prisma, tenant.id),
    listResources(prisma, tenant.id),
  ]);
  const content = contentFor(tenant.slug);
  const theme = resolveThemeId(tenant.themeKey);

  if (theme === "salon") {
    const now = systemClock.now();
    const earliest = await getEarliestByResource(
      { prisma, clock: systemClock },
      { tenantSlug: slug },
    );
    return (
      <SalonStorefront
        tenant={tenant}
        content={content}
        services={services}
        resources={resources}
        earliest={earliest.ok ? earliest.earliest : {}}
        now={now}
      />
    );
  }

  const rental = services.find((s) => s.mode === "MULTI_SLOT");
  if (theme === "court" && rental) {
    const opening = await getOpeningLabel(prisma, tenant, systemClock.now());
    return (
      <main className="mx-auto w-full max-w-3xl pb-0">
        <CourtBoard
          tenantSlug={tenant.slug}
          service={{
            id: rental.id,
            durationMin: rental.durationMin,
            priceSatang: rental.priceSatang,
            slotStepMin: rental.slotStepMin,
            maxSlots: rental.maxSlots,
          }}
          courts={resources.map((r) => ({ id: r.id, name: r.name }))}
          headline={content.headline}
          subtitle={`${tenant.name} · ${opening.label}`}
        />
      </main>
    );
  }

  if (theme === "pet") {
    return <PetStorefront tenant={tenant} content={content} service={services[0]} />;
  }

  return (
    <GenericStorefront
      tenant={tenant}
      content={content}
      services={services}
      resources={resources}
    />
  );
}

export default function TenantPage({ params }: PageProps<"/[tenant]">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-3xl space-y-3 px-5 py-8" role="status">
          <span className="sr-only">กำลังโหลดบริการ</span>
          <Skeleton className="h-40" />
          <Skeleton className="h-24" />
        </div>
      }
    >
      <Storefront params={params} />
    </Suspense>
  );
}
