import Image from "next/image";
import Link from "next/link";

import { ButtonLink } from "@/components/Button";
import { Card } from "@/components/Card";
import { formatBaht, formatServiceFacts } from "@/domain/booking";
import { formatEarliest } from "@/domain/time";
import type { TenantContent } from "@/content/tenants";
import type { ResourceView, ServiceView, TenantSummary } from "@/server/tenant";

/** ราคาเริ่มต้นต่ำสุดของบริการที่ชื่อขึ้นต้นด้วย `prefix` เช่น "ตัดผม เริ่ม 1,200 บาท" */
function startingPrice(services: ServiceView[], prefix: string): string | null {
  const prices = services
    .filter((s) => s.name.startsWith(prefix) && s.priceBaht !== null)
    .map((s) => s.priceBaht as number);
  return prices.length === 0 ? null : `${prefix} เริ่ม ${formatBaht(Math.min(...prices))}`;
}

/** L1 Ivory Atelier: ห้อง + รายการสไตลิสต์ที่มีรูปผลงานกับเวลาว่างเร็วสุด (docs/design/screens) */
export function SalonStorefront({
  tenant,
  content,
  services,
  resources,
  earliest,
  now,
}: {
  tenant: TenantSummary;
  content: TenantContent;
  services: ServiceView[];
  resources: ResourceView[];
  earliest: Record<string, Date>;
  now: Date;
}) {
  const hero = content.hero.kind === "photo" ? content.hero : null;
  const priceNote = [startingPrice(services, "ตัดผม"), startingPrice(services, "ทำสี")]
    .filter(Boolean)
    .join(" · ");

  return (
    <main className="mx-auto w-full max-w-3xl">
      <header className="border-hairline flex items-center justify-between gap-3 border-b px-6 py-4">
        <span className="font-display text-xl tracking-[0.14em] uppercase">{tenant.name}</span>
        <span className="text-ink-muted text-sm tracking-wider">หลังสวน · ชิดลม</span>
      </header>
      {hero ? (
        <Image
          src={hero.src}
          alt={hero.alt}
          width={hero.width}
          height={hero.height}
          priority
          sizes="(min-width: 768px) 768px, 100vw"
          className="h-[250px] w-full object-cover"
        />
      ) : null}

      <div className="space-y-2 px-6 pt-6 pb-2">
        <p className="text-ink-muted text-sm tracking-[0.2em]">HAIR · COLOUR · GROOMING</p>
        <h1 className="font-display text-3xl leading-snug font-normal">{content.headline}</h1>
        <p className="text-ink-muted">{content.tagline}</p>
      </div>

      <ul className="px-6">
        {resources.map((resource) => {
          const profile = content.profiles[resource.name];
          const [role, ...specialties] = (profile?.title ?? "").split(" · ");
          const start = earliest[resource.id];
          return (
            <li key={resource.id} className="border-hairline border-b">
              <Link
                href={`/${tenant.slug}/book?resource=${resource.id}`}
                className="min-h-hit-min flex items-center gap-4 py-3"
              >
                {profile?.image ? (
                  <Image
                    src={profile.image.src}
                    alt={profile.image.alt}
                    width={96}
                    height={96}
                    className="border-accent size-12 shrink-0 rounded-full border object-cover"
                  />
                ) : null}
                <span className="flex flex-1 flex-col">
                  <span className="font-medium">
                    {resource.name}
                    {role ? ` · ${role}` : ""}
                  </span>
                  {specialties.length > 0 ? (
                    <span className="text-ink-muted text-sm">{specialties.join(" · ")}</span>
                  ) : null}
                </span>
                <span className="text-ink-muted text-right text-sm">
                  {start ? (
                    <>
                      ว่างเร็วสุด{" "}
                      <span className="text-ink block text-base font-medium">
                        {formatEarliest(start, now)}
                      </span>
                    </>
                  ) : (
                    "ยังไม่มีเวลาว่าง"
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      <section aria-labelledby="services-heading" className="px-6 pt-8">
        <h2 id="services-heading" className="font-display mb-3 text-xl font-semibold">
          บริการ
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {services.map((service) => {
            const facts = formatServiceFacts(service);
            return (
              <li key={service.id}>
                <Card className="h-full">
                  <h3 className="font-semibold">{service.name}</h3>
                  <p className="text-ink-muted">
                    {facts.duration}
                    {facts.price ? ` · ${facts.price}` : ""}
                  </p>
                </Card>
              </li>
            );
          })}
        </ul>
      </section>

      <div
        data-testid="sticky-bar"
        className="bg-canvas border-hairline sticky bottom-0 mt-8 flex flex-col gap-2 border-t px-6 pt-4 pb-6"
      >
        <ButtonLink href={`/${tenant.slug}/book`} className="tracking-widest">
          จองเวลา
        </ButtonLink>
        {priceNote ? <p className="text-ink-muted text-center text-sm">{priceNote}</p> : null}
      </div>
    </main>
  );
}
