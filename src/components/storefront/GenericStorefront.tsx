import Image from "next/image";

import { Avatar } from "@/components/Avatar";
import { ButtonLink } from "@/components/Button";
import { Card } from "@/components/Card";
import { formatBaht, formatServiceFacts, optionSummary } from "@/domain/booking";
import type { Hero, TenantContent } from "@/content/tenants";
import type { ResourceView, ServiceView, TenantSummary } from "@/server/tenant";

function HeroBlock({ hero, name, tagline }: { hero: Hero; name: string; tagline: string }) {
  const heading = (
    <>
      <h1 className="font-display text-3xl leading-snug font-semibold">{name}</h1>
      {tagline ? <p className="mt-1">{tagline}</p> : null}
    </>
  );
  if (hero.kind === "photo") {
    return (
      <header>
        <Image
          src={hero.src}
          alt={hero.alt}
          width={hero.width}
          height={hero.height}
          priority
          sizes="(min-width: 768px) 768px, 100vw"
          className="h-auto w-full"
        />
        <div className="px-5 pt-5">{heading}</div>
      </header>
    );
  }
  const tone = hero.kind === "accent" ? "bg-accent text-on-accent" : "bg-brand-tint text-ink";
  return <header className={`${tone} px-5 py-10`}>{heading}</header>;
}

/** หน้าร้านทั่วไปสำหรับธีมที่ยังไม่มีแบบเฉพาะ (ร้านรอบ 2–3) */
export function GenericStorefront({
  tenant,
  content,
  services,
  resources,
}: {
  tenant: TenantSummary;
  content: TenantContent;
  services: ServiceView[];
  resources: ResourceView[];
}) {
  return (
    <main className="mx-auto w-full max-w-3xl pb-16">
      <HeroBlock hero={content.hero} name={tenant.name} tagline={content.tagline} />
      <div className="space-y-8 px-5 pt-6">
        <ButtonLink href={`/${tenant.slug}/book`}>จองคิว</ButtonLink>

        <section aria-labelledby="services-heading">
          <h2 id="services-heading" className="mb-3 text-xl font-semibold">
            บริการ
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {services.map((service) => {
              const facts = formatServiceFacts(service);
              const variants = service.options.filter((o) => o.kind === "VARIANT");
              return (
                <li key={service.id}>
                  <Card className="h-full">
                    <h3 className="text-base font-semibold">{service.name}</h3>
                    {variants.length > 0 ? (
                      <ul className="mt-2 space-y-1 text-sm">
                        {variants.map((option) => {
                          const summary = optionSummary(
                            { ...service, priceSatang: service.priceSatang },
                            option,
                          );
                          return (
                            <li key={option.id} className="flex justify-between gap-3">
                              <span className="font-medium">ขนาด {option.label}</span>
                              <span className="text-ink-muted">
                                {summary.durationMin} นาที
                                {summary.priceBaht === null
                                  ? ""
                                  : ` · ${formatBaht(summary.priceBaht)}`}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="text-ink-muted text-sm">
                        {facts.duration}
                        {facts.price ? ` · ${facts.price}` : ""}
                      </p>
                    )}
                  </Card>
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-labelledby="resources-heading">
          <h2 id="resources-heading" className="mb-3 text-xl font-semibold">
            {tenant.resourceLabel}
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {resources.map((resource) => (
              <li key={resource.id}>
                <Card className="flex h-full items-center gap-3">
                  <Avatar name={resource.name} />
                  <p className="font-semibold">{resource.name}</p>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
