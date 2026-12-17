import Image from "next/image";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { Skeleton } from "@/components/Skeleton";
import { formatBaht, formatServiceFacts, optionSummary } from "@/domain/booking";
import { resolveThemeId } from "@/domain/theme";
import { contentFor, type Hero } from "@/content/tenants";
import { getPrisma } from "@/server/db";
import { listResources, listServices } from "@/server/tenant";

import { loadTenant } from "./load-tenant";

function HeroBlock({
  hero,
  name,
  tagline,
  wordmark,
}: {
  hero: Hero;
  name: string;
  tagline: string;
  wordmark: boolean;
}) {
  const heading = (
    <>
      <h1
        className={`font-display text-3xl leading-snug ${wordmark ? "tracking-[0.14em] uppercase" : "font-semibold"}`}
      >
        {name}
      </h1>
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

  return (
    <main className="mx-auto w-full max-w-3xl pb-16">
      <HeroBlock
        hero={content.hero}
        name={tenant.name}
        tagline={content.tagline}
        wordmark={theme === "salon"}
      />

      <div className="space-y-8 px-5 pt-6">
        <div>
          <Button disabled>จองคิว</Button>
          <p className="text-ink-muted mt-2 text-sm">ระบบจองออนไลน์กำลังพัฒนา ยังกดจองไม่ได้ในตอนนี้</p>
        </div>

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
                      <>
                        <p className="text-ink-muted text-sm">
                          {facts.price ? `เริ่มต้น ${facts.price}` : "เลือกขนาด"}
                        </p>
                        <ul className="mt-2 space-y-1 text-sm">
                          {variants.map((option) => {
                            const summary = optionSummary(
                              {
                                ...service,
                                priceSatang:
                                  service.priceBaht === null ? null : service.priceBaht * 100,
                              },
                              option,
                            );
                            return (
                              <li key={option.id} className="flex justify-between gap-3">
                                <span className="font-medium">ไซส์ {option.label}</span>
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
                      </>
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
            {resources.map((resource) => {
              const profile = content.profiles[resource.name];
              return (
                <li key={resource.id}>
                  <Card className="flex h-full items-center gap-3">
                    <Avatar name={resource.name} />
                    <div>
                      <p className="font-semibold">{resource.name}</p>
                      {profile ? <p className="text-ink-muted text-sm">{profile.title}</p> : null}
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
        </section>

        {resources.some((r) => content.profiles[r.name]?.image) ? (
          <section aria-labelledby="work-heading">
            <h2 id="work-heading" className="mb-3 text-xl font-semibold">
              ผลงาน
            </h2>
            <ul className="grid grid-cols-3 gap-2">
              {resources.flatMap((r) => {
                const image = content.profiles[r.name]?.image;
                return image
                  ? [
                      <li key={r.id}>
                        <Image
                          src={image.src}
                          alt={image.alt}
                          width={640}
                          height={640}
                          sizes="(min-width: 768px) 240px, 33vw"
                          className="rounded-card aspect-square w-full object-cover"
                        />
                      </li>,
                    ]
                  : [];
              })}
            </ul>
          </section>
        ) : null}
      </div>
    </main>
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
