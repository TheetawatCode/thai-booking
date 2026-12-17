"use client";

import { useState } from "react";

import { ButtonLink } from "@/components/Button";
import { formatBaht, formatDuration } from "@/domain/booking";

export interface PetSize {
  id: string;
  label: string;
  /** ชื่อเรียก เช่น "ตัวกลาง" */
  name: string;
  hint: string;
  durationMin: number;
  priceBaht: number | null;
}

/** P1 เลือกขนาดน้อง: แตะแล้วเห็นราคาและเวลาทันที ปุ่มจองพาไปเลือกเวลาโดยจำขนาดไว้ */
export function PetSizePicker({
  tenantSlug,
  serviceId,
  sizes,
  initial = "M",
}: {
  tenantSlug: string;
  serviceId: string;
  sizes: PetSize[];
  initial?: string;
}) {
  const [picked, setPicked] = useState(
    sizes.find((s) => s.label === initial)?.id ?? sizes[0]?.id ?? "",
  );
  const current = sizes.find((s) => s.id === picked);

  return (
    <section aria-labelledby="size-heading" className="px-5 pt-6">
      <h2 id="size-heading" className="font-display text-2xl font-semibold">
        น้องตัวประมาณไหน?
      </h2>
      <p className="text-ink-muted">เลือกขนาดแล้วดูเวลาและราคาได้ทันที</p>

      <fieldset className="mt-4 space-y-3">
        <legend className="sr-only">ขนาดน้อง</legend>
        {sizes.map((size) => (
          <label key={size.id} className="relative block cursor-pointer">
            <input
              type="radio"
              name="size"
              value={size.id}
              checked={size.id === picked}
              onChange={() => setPicked(size.id)}
              className="peer absolute inset-0 size-full cursor-pointer opacity-0"
            />
            <span className="border-hairline bg-surface rounded-card peer-checked:border-ink peer-checked:bg-brand-tint peer-focus-visible:outline-focus min-h-hit-min flex items-center gap-4 border-2 px-4 py-3 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2">
              <span
                aria-hidden="true"
                className="bg-brand-tint font-display flex size-12 shrink-0 items-center justify-center rounded-md text-xl font-bold"
              >
                {size.label}
              </span>
              <span className="flex flex-1 flex-col">
                <span className="font-semibold">
                  <span className="sr-only">ขนาด {size.label} </span>
                  {size.name}
                </span>
                <span className="text-ink-muted text-sm">{size.hint}</span>
              </span>
              <span className="flex flex-col text-right">
                <span className="font-semibold">
                  {size.priceBaht === null ? "" : formatBaht(size.priceBaht)}
                </span>
                <span className="text-ink-muted text-sm">{formatDuration(size.durationMin)}</span>
              </span>
            </span>
          </label>
        ))}
      </fieldset>

      {current ? (
        <p data-testid="size-summary" aria-live="polite" className="mt-4 font-medium">
          ขนาด {current.label} ({current.name}) ·{" "}
          {current.priceBaht === null ? "" : `${formatBaht(current.priceBaht)} · `}
          {formatDuration(current.durationMin)}
        </p>
      ) : null}

      <div data-testid="sticky-bar" className="bg-canvas sticky bottom-0 mt-4 pt-3 pb-6">
        <ButtonLink
          className="w-full"
          href={`/${tenantSlug}/book?service=${serviceId}${picked ? `&options=${picked}` : ""}`}
        >
          {current ? `เลือกเวลาสำหรับน้อง${current.name}` : "เลือกเวลา"}
        </ButtonLink>
      </div>
    </section>
  );
}
