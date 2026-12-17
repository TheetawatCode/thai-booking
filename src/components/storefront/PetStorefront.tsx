import type { TenantContent } from "@/content/tenants";
import type { ServiceView, TenantSummary } from "@/server/tenant";

import { PetSizePicker, type PetSize } from "./PetSizePicker";

/** ภาพประกอบน้องหมา (SVG ในโค้ด ใช้เฉพาะ token สีของธีม) */
function Dog() {
  return (
    <svg
      role="img"
      aria-label="ภาพประกอบน้องหมายิ้ม"
      width="170"
      height="170"
      viewBox="0 0 170 170"
      className="absolute right-2 bottom-0"
    >
      <ellipse cx="85" cy="150" rx="70" ry="22" className="fill-surface" />
      <path d="M40 70 Q30 30 55 38 L62 62 Z" className="fill-ink" />
      <path d="M130 70 Q140 30 115 38 L108 62 Z" className="fill-ink" />
      <circle cx="85" cy="92" r="52" strokeWidth="4" className="fill-surface stroke-ink" />
      <circle cx="66" cy="86" r="6" className="fill-ink" />
      <circle cx="104" cy="86" r="6" className="fill-ink" />
      <ellipse cx="85" cy="104" rx="9" ry="6" className="fill-ink" />
      <path
        d="M72 116 Q85 128 98 116"
        fill="none"
        strokeWidth="4"
        strokeLinecap="round"
        className="stroke-ink"
      />
      <circle cx="52" cy="108" r="7" className="fill-danger-tint" />
      <circle cx="118" cy="108" r="7" className="fill-danger-tint" />
    </svg>
  );
}

/** P1 เลือกขนาดน้อง S/M/L แล้วเห็นราคาและเวลาทันที (docs/design/screens) */
export function PetStorefront({
  tenant,
  content,
  service,
}: {
  tenant: TenantSummary;
  content: TenantContent;
  service: ServiceView | undefined;
}) {
  const sizes: PetSize[] = (service?.options ?? [])
    .filter((o) => o.kind === "VARIANT")
    .map((o) => {
      const note = content.variantNotes?.[o.label];
      const base = service?.priceBaht ?? null;
      return {
        id: o.id,
        label: o.label,
        name: note?.name ?? `ไซส์ ${o.label}`,
        hint: note?.hint ?? "",
        durationMin: (service?.durationMin ?? 0) + o.extraDurationMin,
        priceBaht: base === null ? null : base + Math.round(o.priceDeltaSatang / 100),
      };
    });

  return (
    <main className="mx-auto w-full max-w-3xl pb-4">
      <header className="bg-accent text-on-accent relative h-[270px] overflow-hidden px-5 pt-5">
        <p className="font-semibold">{tenant.name}</p>
        <h1 className="font-display mt-1 w-52 text-4xl leading-tight font-bold">
          {content.headline.split(" ").map((part) => (
            <span key={part} className="block">
              {part}{" "}
            </span>
          ))}
        </h1>
        <Dog />
      </header>
      {service && sizes.length > 0 ? (
        <PetSizePicker tenantSlug={tenant.slug} serviceId={service.id} sizes={sizes} />
      ) : null}
    </main>
  );
}
