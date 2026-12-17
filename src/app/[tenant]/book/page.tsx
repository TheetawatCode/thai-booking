import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { BookingFlow } from "@/components/booking/BookingFlow";
import type { FlowInitial, FlowService } from "@/components/booking/flow-types";
import { Skeleton } from "@/components/Skeleton";
import { contentFor } from "@/content/tenants";
import { getPrisma } from "@/server/db";
import { listResources, listServices } from "@/server/tenant";

import { loadTenant } from "../load-tenant";

export const metadata: Metadata = { title: "จองคิว" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * ค่าที่หน้าร้านส่งมาทาง query ใช้เป็นแค่ "ค่าเริ่มต้น" และตรวจกับข้อมูลของร้านนี้ก่อนเสมอ
 * (ไม่ใช่สิทธิ์ใดๆ ฝั่งเซิร์ฟเวอร์ตรวจซ้ำตอนจองอยู่แล้ว) ค่าที่ไม่ตรงถูกทิ้งเงียบๆ
 */
function parseInitial(
  query: Record<string, string | string[] | undefined>,
  services: FlowService[],
  resourceIds: string[],
): FlowInitial {
  const service = services.find((s) => s.id === first(query["service"]));
  const requested = (first(query["options"]) ?? "").split(",").filter((id) => UUID.test(id));
  const optionIds = service
    ? requested.filter((id) => service.options.some((o) => o.id === id))
    : [];
  const resource = first(query["resource"]);
  const validResource =
    resource === "ANY" || (resource && resourceIds.includes(resource) && UUID.test(resource))
      ? resource
      : undefined;
  const startRaw = first(query["start"]);
  const start =
    service && validResource && startRaw && !Number.isNaN(Date.parse(startRaw))
      ? new Date(startRaw).toISOString()
      : undefined;
  const slots = Number(first(query["slots"]));
  return {
    ...(service ? { serviceId: service.id } : {}),
    optionIds,
    ...(validResource ? { resourceId: validResource } : {}),
    ...(start ? { start } : {}),
    ...(start && Number.isInteger(slots) && slots >= 1 && slots <= 24 ? { slots } : {}),
  };
}

async function BookContent({
  params,
  searchParams,
}: {
  params: PageProps<"/[tenant]/book">["params"];
  searchParams: PageProps<"/[tenant]/book">["searchParams"];
}) {
  const { tenant: slug } = await params;
  const query = await searchParams;
  const tenant = await loadTenant(slug);
  if (!tenant) notFound();
  const prisma = getPrisma();
  const [serviceViews, resources] = await Promise.all([
    listServices(prisma, tenant.id),
    listResources(prisma, tenant.id),
  ]);
  const services: FlowService[] = serviceViews.map((s) => ({
    id: s.id,
    name: s.name,
    durationMin: s.durationMin,
    priceSatang: s.priceSatang,
    mode: s.mode,
    slotStepMin: s.slotStepMin,
    maxSlots: s.maxSlots,
    options: s.options,
    resourceIds: s.resourceIds,
  }));
  const content = contentFor(tenant.slug);
  return (
    <BookingFlow
      tenant={{ slug: tenant.slug, name: tenant.name, resourceLabel: tenant.resourceLabel }}
      services={services}
      resources={resources.map((r) => ({ id: r.id, name: r.name }))}
      allowAny={tenant.allowAnyResource}
      variantLegend={content.variantLegend ?? "ตัวเลือก"}
      variantNotes={content.variantNotes ?? {}}
      initial={parseInitial(
        query,
        services,
        resources.map((r) => r.id),
      )}
    />
  );
}

export default function BookPage({ params, searchParams }: PageProps<"/[tenant]/book">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-3xl space-y-3 px-5 py-8" role="status">
          <span className="sr-only">กำลังโหลดหน้าจอง</span>
          <Skeleton className="h-10" />
          <Skeleton className="h-40" />
        </div>
      }
    >
      <BookContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
