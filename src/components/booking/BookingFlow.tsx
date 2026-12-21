"use client";

import { CalendarX, CircleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { Button, ButtonLink } from "@/components/Button";
import { bookingQuote, formatBaht, formatDuration } from "@/domain/booking";
import { formatThaiDate, formatThaiTime } from "@/domain/time";
import { customerSchema } from "@/server/booking/input";

import {
  hasSlots,
  slotsFor,
  useAvailability,
  type AvailabilityDTO,
  type SlotDTO,
} from "./availability";
import { AvailabilityError, AvailabilityLoading } from "./AvailabilityFallback";
import { BookingSummaryCard, optionName, type SummaryData } from "./BookingSummaryCard";
import { ContactForm, type ContactErrors, type ContactValues } from "./ContactForm";
import { DayStrip } from "./DayStrip";
import type { FlowOption, FlowProps } from "./flow-types";

type StepId = "service" | "resource" | "time" | "contact" | "review";

interface Selection {
  start: string;
  slots: number;
}

interface Alternative {
  startsAt: string;
  endsAt: string;
}

type SubmitProblem =
  { kind: "taken"; alternatives: Alternative[] } | { kind: "message"; messages: string[] };

const OPTION_BOX =
  "flex min-h-hit-min cursor-pointer items-center gap-3 rounded-card border border-hairline bg-surface p-3 has-[:checked]:border-brand has-[:checked]:bg-brand-tint has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus";

function RadioBox({
  name,
  checked,
  onChange,
  children,
  type = "radio",
}: {
  name: string;
  checked: boolean;
  onChange: () => void;
  children: React.ReactNode;
  type?: "radio" | "checkbox";
}) {
  return (
    <label className={OPTION_BOX}>
      <input
        type={type}
        name={name}
        checked={checked}
        onChange={onChange}
        className="accent-brand size-5 shrink-0"
      />
      <span className="flex flex-1 flex-wrap items-baseline justify-between gap-x-3">
        {children}
      </span>
    </label>
  );
}

function money(satang: number | null): string | null {
  return satang === null ? null : formatBaht(Math.round(satang / 100));
}

export function BookingFlow({
  tenant,
  services,
  resources,
  allowAny,
  variantLegend,
  variantNotes,
  initial,
}: FlowProps) {
  const router = useRouter();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const takenRef = useRef<HTMLDivElement>(null);
  const mounted = useRef(false);

  // --- เลือกอะไรไว้บ้าง (ทั้งหมดอยู่ใน state เดียวกัน ข้อมูลจึงไม่หายเมื่อจองชนกันหรือย้อนขั้น) ---
  const [serviceId, setServiceId] = useState(
    initial.serviceId ?? (services.length === 1 ? (services[0]?.id ?? "") : ""),
  );
  const [optionIds, setOptionIds] = useState<string[]>(initial.optionIds);
  const [resourceId, setResourceId] = useState(initial.resourceId ?? "");
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const [selection, setSelection] = useState<Selection | null>(
    initial.start ? { start: initial.start, slots: initial.slots ?? 1 } : null,
  );
  const [contact, setContact] = useState<ContactValues>({
    name: "",
    phone: "",
    email: "",
    note: "",
  });
  const [contactErrors, setContactErrors] = useState<ContactErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [problem, setProblem] = useState<SubmitProblem | null>(null);

  const service = services.find((s) => s.id === serviceId);
  const chosenOptions = useMemo<FlowOption[]>(
    () => (service?.options ?? []).filter((o) => optionIds.includes(o.id)),
    [service, optionIds],
  );
  const variants = service?.options.filter((o) => o.kind === "VARIANT") ?? [];
  const addons = service?.options.filter((o) => o.kind === "ADDON") ?? [];
  const resourceChoices = resources.filter((r) => !service || service.resourceIds.includes(r.id));

  // --- ขั้นตอนที่แสดง: ข้ามขั้นที่หน้าร้านเลือกมาแล้ว หรือไม่มีอะไรให้เลือก ---
  const serviceNeedsVariant = (id: string | undefined) =>
    (services.find((s) => s.id === id)?.options ?? []).some((o) => o.kind === "VARIANT");
  const [hidden, setHidden] = useState<ReadonlySet<StepId>>(() => {
    const set = new Set<StepId>();
    const only = services.length === 1 && (services[0]?.options.length ?? 0) === 0;
    const locked =
      initial.serviceId !== undefined &&
      (!serviceNeedsVariant(initial.serviceId) || initial.optionIds.length > 0);
    if (only || locked) set.add("service");
    if (initial.resourceId) set.add("resource");
    if (initial.start) set.add("time");
    return set;
  });
  const steps = (["service", "resource", "time", "contact", "review"] as const).filter(
    (s) => !hidden.has(s),
  );
  const [step, setStep] = useState<StepId>(() => steps[0] ?? "contact");
  const stepIndex = steps.indexOf(step);

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

  useEffect(() => {
    if (problem?.kind === "taken") takenRef.current?.focus();
  }, [problem]);

  // --- เวลาว่าง (โหลดเมื่อถึงขั้นเลือกเวลาหรือมีเวลาที่เลือกมาจากหน้าร้านแล้ว) ---
  const needsAvailability = step === "time" || (step === "review" && problem !== null);
  const { state, reload } = useAvailability(tenant.slug, serviceId, optionIds, needsAvailability);
  const data: AvailabilityDTO | null = state.status === "ready" ? state.data : null;

  const effectiveDate = useMemo(() => {
    if (!data) return null;
    if (pickedDate) return pickedDate;
    if (selection) {
      const day = data.days.find((d) => d.slots.some((s) => s.start === selection.start));
      if (day) return day.date;
    }
    return data.days.find((d) => hasSlots(d, resourceId))?.date ?? data.days[0]?.date ?? null;
  }, [data, pickedDate, selection, resourceId]);
  const day = data?.days.find((d) => d.date === effectiveDate);
  const daySlots: SlotDTO[] = day ? slotsFor(day, resourceId) : [];
  const selectedSlot = daySlots.find((s) => s.start === selection?.start);

  const resourceName =
    resourceId === "ANY"
      ? `ไม่ระบุ${tenant.resourceLabel}`
      : (resources.find((r) => r.id === resourceId)?.name ?? null);
  const summary: SummaryData = {
    service,
    options: chosenOptions,
    resourceLabel: tenant.resourceLabel,
    resourceName,
    start: selection?.start ?? null,
    slots: selection?.slots ?? 1,
    timeTaken: problem?.kind === "taken",
    ...(step === "review"
      ? {
          contactName: contact.name.trim(),
          contactPhone: contact.phone,
          contactNote: contact.note.trim(),
        }
      : {}),
  };

  // --- ตัวจัดการ: เปลี่ยนของที่กระทบเวลาแล้วต้องเลือกเวลาใหม่ ---
  function clearTime() {
    setSelection(null);
    setPickedDate(null);
    setProblem(null);
  }
  function chooseService(id: string) {
    setServiceId(id);
    setOptionIds([]);
    setResourceId((current) => {
      const next = services.find((s) => s.id === id);
      return next && current && current !== "ANY" && !next.resourceIds.includes(current)
        ? ""
        : current;
    });
    clearTime();
  }
  function chooseVariant(id: string) {
    setOptionIds((current) => [
      ...current.filter((c) => service?.options.find((o) => o.id === c)?.kind !== "VARIANT"),
      id,
    ]);
    clearTime();
  }
  function toggleAddon(id: string) {
    setOptionIds((current) =>
      current.includes(id) ? current.filter((c) => c !== id) : [...current, id],
    );
    clearTime();
  }

  // --- ถัดไป / ย้อนกลับ ---
  function stepReady(): boolean {
    if (step === "service") {
      return (
        !!service && (variants.length === 0 || chosenOptions.some((o) => o.kind === "VARIANT"))
      );
    }
    if (step === "resource") return resourceId !== "";
    if (step === "time") return selection !== null;
    return true;
  }
  function validateContact(): boolean {
    const errors: ContactErrors = {};
    if (!contact.name.trim()) errors.name = "กรุณากรอกชื่อ เพื่อให้ร้านเรียกคุณได้ถูกต้อง";
    if (!contact.phone.trim()) errors.phone = "กรุณากรอกเบอร์โทรศัพท์ เช่น 081-555-0123";
    const parsed = customerSchema.safeParse({
      name: contact.name,
      phone: contact.phone,
      ...(contact.email.trim() ? { email: contact.email.trim() } : {}),
      note: contact.note,
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof ContactValues | undefined;
        if (key && !errors[key]) errors[key] = issue.message;
      }
    }
    setContactErrors(errors);
    if (Object.keys(errors).length > 0) {
      requestAnimationFrame(() => {
        document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      });
      return false;
    }
    return true;
  }
  function goNext() {
    if (!stepReady()) return;
    if (step === "contact" && !validateContact()) return;
    const target = steps[stepIndex + 1];
    if (target) setStep(target);
  }
  function goBack() {
    const target = steps[stepIndex - 1];
    if (target) {
      setProblem(null);
      setStep(target);
    }
  }

  // --- ส่งคำขอจอง ---
  async function submit() {
    if (!service || !selection || submitting) return;
    setSubmitting(true);
    setProblem(null);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          tenantSlug: tenant.slug,
          serviceId: service.id,
          resourceId,
          optionIds,
          slots: selection.slots,
          startsAt: selection.start,
          customer: {
            name: contact.name.trim(),
            phone: contact.phone,
            ...(contact.email.trim() ? { email: contact.email.trim() } : {}),
            ...(contact.note.trim() ? { note: contact.note.trim() } : {}),
          },
        }),
      });
      const body = (await res.json()) as {
        ok: boolean;
        code?: string;
        manageToken?: string;
        alternatives?: Alternative[];
        issues?: { path: string; message: string }[];
        message?: string;
      };
      if (res.status === 201 && body.manageToken) {
        router.push(`/${tenant.slug}/manage/${body.manageToken}?new=1`);
        return;
      }
      if (body.code === "SLOT_TAKEN" || body.code === "SLOT_UNAVAILABLE") {
        reload();
        setProblem({ kind: "taken", alternatives: body.alternatives ?? [] });
      } else if (body.code === "INVALID_INPUT" && body.issues?.length) {
        setProblem({ kind: "message", messages: body.issues.map((i) => i.message) });
      } else if (res.status === 429 && body.message) {
        setProblem({ kind: "message", messages: [body.message] });
      } else {
        setProblem({
          kind: "message",
          messages: ["จองไม่สำเร็จ ระบบขัดข้องชั่วคราว กรุณากด “ยืนยันการจอง” อีกครั้ง ข้อมูลที่กรอกยังอยู่ครบ"],
        });
      }
    } catch {
      setProblem({
        kind: "message",
        messages: [
          "จองไม่สำเร็จ เชื่อมต่อไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วกด “ยืนยันการจอง” อีกครั้ง ข้อมูลที่กรอกยังอยู่ครบ",
        ],
      });
    } finally {
      setSubmitting(false);
    }
  }

  function pickAlternative(alt: Alternative) {
    if (selection) setSelection({ ...selection, start: alt.startsAt });
    setProblem(null);
  }
  function chooseAnotherTime() {
    setHidden((current) => new Set([...current].filter((s) => s !== "time")));
    setProblem(null);
    setPickedDate(null);
    setStep("time");
  }

  // --- หน้าตา ---
  const labels: Record<StepId, string> = {
    service: "บริการ",
    resource: tenant.resourceLabel,
    time: "วัน-เวลา",
    contact: "ข้อมูลผู้จอง",
    review: "ยืนยัน",
  };
  const headings: Record<StepId, string> = {
    service: "เลือกบริการ",
    resource: `เลือก${tenant.resourceLabel}`,
    time: "เลือกวันและเวลา",
    contact: "ข้อมูลผู้จอง",
    review: "ตรวจสอบและยืนยัน",
  };
  const last = stepIndex === steps.length - 1;
  const ready = stepReady();
  const hint: Partial<Record<StepId, string>> = {
    service: "เลือกบริการและขนาดก่อนจึงจะไปต่อได้",
    resource: `เลือก${tenant.resourceLabel}ก่อนจึงจะไปต่อได้`,
    time: "เลือกเวลาก่อนจึงจะไปต่อได้",
  };

  function renderService() {
    return (
      <div className="space-y-5">
        {services.length > 1 || !service ? (
          <fieldset className="space-y-2">
            <legend className="mb-2 font-medium">บริการ</legend>
            {services.map((s) => (
              <RadioBox
                key={s.id}
                name="service"
                checked={s.id === serviceId}
                onChange={() => chooseService(s.id)}
              >
                <span className="font-medium">{s.name}</span>
                <span className="text-ink-muted">
                  {formatDuration(s.durationMin, s.mode === "MULTI_SLOT")}
                  {money(s.priceSatang) ? ` · ${money(s.priceSatang)}` : ""}
                </span>
              </RadioBox>
            ))}
          </fieldset>
        ) : (
          <p className="font-medium">{service.name}</p>
        )}
        {service && variants.length > 0 ? (
          <fieldset className="space-y-2">
            <legend className="mb-2 font-medium">{variantLegend}</legend>
            {variants.map((o) => {
              const note = variantNotes[o.label];
              const q = bookingQuote(service, [o], 1);
              return (
                <RadioBox
                  key={o.id}
                  name="variant"
                  checked={optionIds.includes(o.id)}
                  onChange={() => chooseVariant(o.id)}
                >
                  <span>
                    <span className="font-medium">ขนาด {o.label}</span>
                    {note ? <span> {note.name}</span> : null}
                    {note ? (
                      <span className="text-ink-muted block text-sm">{note.hint}</span>
                    ) : null}
                  </span>
                  <span className="text-right">
                    {q.totalPriceSatang !== null ? (
                      <span className="block font-medium">{money(q.totalPriceSatang)}</span>
                    ) : null}
                    <span className="text-ink-muted block text-sm">
                      {formatDuration(q.durationMin)}
                    </span>
                  </span>
                </RadioBox>
              );
            })}
          </fieldset>
        ) : null}
        {service && addons.length > 0 ? (
          <fieldset className="space-y-2">
            <legend className="mb-2 font-medium">บริการเสริม</legend>
            {addons.map((o) => (
              <RadioBox
                key={o.id}
                type="checkbox"
                name="addon"
                checked={optionIds.includes(o.id)}
                onChange={() => toggleAddon(o.id)}
              >
                <span className="font-medium">{optionName(o)}</span>
                <span className="text-ink-muted">
                  +{formatDuration(o.extraDurationMin)}
                  {o.priceDeltaSatang ? ` · +${money(o.priceDeltaSatang)}` : ""}
                </span>
              </RadioBox>
            ))}
          </fieldset>
        ) : null}
      </div>
    );
  }

  function renderResource() {
    return (
      <fieldset className="space-y-2">
        <legend className="sr-only">{tenant.resourceLabel}</legend>
        {allowAny ? (
          <RadioBox
            name="resource"
            checked={resourceId === "ANY"}
            onChange={() => {
              setResourceId("ANY");
              clearTime();
            }}
          >
            <span className="font-medium">{`ไม่ระบุ${tenant.resourceLabel}`}</span>
            <span className="text-ink-muted">ได้เวลาเร็วที่สุด</span>
          </RadioBox>
        ) : null}
        {resourceChoices.map((r) => (
          <RadioBox
            key={r.id}
            name="resource"
            checked={resourceId === r.id}
            onChange={() => {
              setResourceId(r.id);
              clearTime();
            }}
          >
            <span className="font-medium">{r.name}</span>
          </RadioBox>
        ))}
      </fieldset>
    );
  }

  function renderTime() {
    if (state.status === "loading" || state.status === "idle") return <AvailabilityLoading />;
    if (state.status === "error") return <AvailabilityError onRetry={reload} />;
    const days = state.data.days;
    const nextFree = days.find((d) => d.date > (effectiveDate ?? "") && hasSlots(d, resourceId));
    const choices = selectedSlot?.choices ?? [];
    return (
      <div className="space-y-4">
        <DayStrip
          days={days}
          today={state.data.today}
          resourceId={resourceId}
          selected={effectiveDate}
          onSelect={(date) => {
            setPickedDate(date);
            setSelection(null);
          }}
        />
        {daySlots.length === 0 ? (
          <div
            data-testid="empty-day"
            className="bg-surface border-hairline rounded-card space-y-3 border p-4"
          >
            <p className="flex items-center gap-2 font-medium">
              <CalendarX aria-hidden="true" size={20} className="shrink-0" />
              ไม่มีเวลาว่างในวันนี้
            </p>
            {nextFree ? (
              <>
                <p className="text-ink-muted">วันนี้ร้านปิดหรือเต็มแล้ว ลองดูวันถัดไปที่ยังมีเวลาว่าง</p>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setPickedDate(nextFree.date);
                    setSelection(null);
                  }}
                >
                  ไปวันว่างถัดไป
                </Button>
              </>
            ) : (
              <p className="text-ink-muted">
                ไม่มีเวลาว่างใน 14 วันข้างหน้า ลองเลือกบริการหรือ{tenant.resourceLabel}อื่น
              </p>
            )}
          </div>
        ) : (
          <ul aria-label="เวลาว่าง" className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {daySlots.map((slot) => {
              const on = slot.start === selection?.start;
              return (
                <li key={slot.start}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setSelection({
                        start: slot.start,
                        slots: slot.choices.some((c) => c.slots === (selection?.slots ?? 1))
                          ? (selection?.slots ?? 1)
                          : (slot.choices[0]?.slots ?? 1),
                      })
                    }
                    className={`min-h-hit-min rounded-sm border px-2 text-base font-medium ${
                      on
                        ? "bg-brand text-on-brand border-brand"
                        : "bg-slot-free text-on-slot-free border-hairline"
                    }`}
                  >
                    {formatThaiTime(new Date(slot.start))}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {selectedSlot && choices.length > 1 && service ? (
          <fieldset className="space-y-2">
            <legend className="mb-2 font-medium">ระยะเวลา</legend>
            {choices.map((c) => {
              const q = bookingQuote(service, chosenOptions, c.slots);
              return (
                <RadioBox
                  key={c.slots}
                  name="slots"
                  checked={selection?.slots === c.slots}
                  onChange={() => selection && setSelection({ ...selection, slots: c.slots })}
                >
                  <span className="font-medium">
                    {formatDuration(q.durationMin, service.mode === "MULTI_SLOT")}
                  </span>
                  <span className="text-ink-muted">{money(q.totalPriceSatang)}</span>
                </RadioBox>
              );
            })}
          </fieldset>
        ) : null}
      </div>
    );
  }

  function renderProblem() {
    if (!problem) return null;
    if (problem.kind === "message") {
      return (
        <div
          role="alert"
          className="border-danger bg-danger-tint rounded-card space-y-1 border p-4"
        >
          {problem.messages.map((m) => (
            <p key={m} className="flex items-start gap-2">
              <CircleAlert aria-hidden="true" size={20} className="text-danger mt-1 shrink-0" />
              <span>{m}</span>
            </p>
          ))}
        </div>
      );
    }
    return (
      <div
        ref={takenRef}
        tabIndex={-1}
        role="alert"
        className="border-warning bg-warning-tint rounded-card space-y-3 border p-4"
      >
        <p className="flex items-start gap-2 font-medium">
          <CircleAlert aria-hidden="true" size={20} className="text-warning mt-1 shrink-0" />
          <span>ช่วงเวลานี้เพิ่งถูกจองไป</span>
        </p>
        <p>มีคนจองตัดหน้าไปแล้ว ข้อมูลที่คุณกรอกยังอยู่ครบ เลือกเวลาใกล้เคียงด้านล่างได้เลย</p>
        {problem.alternatives.length > 0 && service ? (
          <ul data-testid="alternatives" className="space-y-2">
            {problem.alternatives.map((alt) => {
              const start = new Date(alt.startsAt);
              return (
                <li key={alt.startsAt}>
                  <Button
                    variant="secondary"
                    className="w-full"
                    onClick={() => pickAlternative(alt)}
                  >
                    {`${formatThaiDate(start)} · ${formatThaiTime(start)}–${formatThaiTime(new Date(alt.endsAt))}`}
                  </Button>
                </li>
              );
            })}
          </ul>
        ) : null}
        <Button variant="secondary" onClick={chooseAnotherTime}>
          เลือกเวลาอื่น
        </Button>
      </div>
    );
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-5 pt-5 pb-8">
      <h1 className="font-display text-2xl leading-snug font-semibold">จองคิว · {tenant.name}</h1>
      <p className="text-ink-muted mt-1">
        ขั้นที่ {stepIndex + 1} จาก {steps.length}
      </p>
      <ol aria-label="ขั้นตอนการจอง" className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {steps.map((s, i) => (
          <li
            key={s}
            aria-current={s === step ? "step" : undefined}
            className={s === step ? "text-ink font-semibold underline" : "text-ink-muted"}
          >
            {i + 1}. {labels[s]}
          </li>
        ))}
      </ol>

      <form
        className="mt-6 space-y-5"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (last) void submit();
          else goNext();
        }}
      >
        <h2 ref={headingRef} tabIndex={-1} className="font-display text-xl font-semibold">
          {headings[step]}
        </h2>

        {step === "service" ? renderService() : null}
        {step === "resource" ? renderResource() : null}
        {step === "time" ? renderTime() : null}
        {step === "contact" ? (
          <ContactForm values={contact} errors={contactErrors} onChange={setContact} />
        ) : null}
        {step === "review" ? renderProblem() : null}

        {step !== "service" || service ? <BookingSummaryCard data={summary} /> : null}

        <div
          data-testid="sticky-bar"
          className="bg-canvas border-hairline sticky bottom-0 -mx-5 flex flex-col gap-2 border-t px-5 py-3"
        >
          {!ready && hint[step] ? (
            <p id="step-hint" className="text-ink-muted text-sm">
              {hint[step]}
            </p>
          ) : null}
          <div className="flex gap-3">
            {stepIndex > 0 ? (
              <Button variant="secondary" onClick={goBack}>
                ย้อนกลับ
              </Button>
            ) : (
              <ButtonLink variant="secondary" href={`/${tenant.slug}`}>
                กลับหน้าร้าน
              </ButtonLink>
            )}
            <Button
              type="submit"
              disabled={!ready || submitting || problem?.kind === "taken"}
              aria-describedby={!ready && hint[step] ? "step-hint" : undefined}
              className="flex-1"
            >
              {last ? (submitting ? "กำลังจอง…" : "ยืนยันการจอง") : "ถัดไป"}
            </Button>
          </div>
        </div>
      </form>
    </main>
  );
}
