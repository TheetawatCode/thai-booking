"use client";

import { CircleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";

import { createWalkInAction, walkInSlotsAction, type ActionFailure } from "@/app/admin/actions";
import {
  ContactForm,
  type ContactErrors,
  type ContactValues,
} from "@/components/booking/ContactForm";
import { formatBaht } from "@/domain/booking";
import { formatThaiDate, formatThaiTime } from "@/domain/time";
import type { DayDTO } from "@/server/admin/dto";
import type { WalkInFormData } from "@/server/admin";

import { SlotPicker, type PickedSlot } from "./SlotPicker";

type Service = WalkInFormData["services"][number];
type SlotsState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; today: string; days: DayDTO[] };

const LEGEND = "mb-2 block text-lg font-semibold";
const CHOICE = "min-h-hit-min flex w-full items-center gap-3 rounded-sm border px-3 py-2 text-left";

const EMPTY_CONTACT: ContactValues = { name: "", phone: "", email: "", note: "" };

/** แปลง issue ของเซิร์ฟเวอร์ (path เช่น customer.phone) เป็นข้อความใต้ช่อง */
function fieldErrors(issues: ActionFailure["issues"]): ContactErrors {
  const out: ContactErrors = {};
  for (const i of issues ?? []) {
    const key = i.path.replace(/^customer\./, "");
    if (key === "name" || key === "phone" || key === "email" || key === "note") {
      out[key] ??= i.message;
    }
  }
  return out;
}

/** สร้างนัดแทนลูกค้า (walk-in / โทรมาจอง): เลือกบริการ ตัวเลือก ผู้ให้บริการ เวลา แล้วกรอกข้อมูลผู้จอง */
export function WalkInForm({ data }: { data: WalkInFormData }) {
  const router = useRouter();
  const uid = useId();
  const [serviceId, setServiceId] = useState("");
  const [optionIds, setOptionIds] = useState<string[]>([]);
  const [resourceId, setResourceId] = useState("");
  const [slots, setSlots] = useState<SlotsState>({ status: "idle" });
  const [reload, setReload] = useState(0);
  const [picked, setPicked] = useState<PickedSlot | null>(null);
  const [contact, setContact] = useState<ContactValues>(EMPTY_CONTACT);
  const [errors, setErrors] = useState<ContactErrors>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ActionFailure | null>(null);

  const service: Service | undefined = data.services.find((s) => s.id === serviceId);
  const resources = service ? data.resources.filter((r) => service.resourceIds.includes(r.id)) : [];
  const optionKey = optionIds.toSorted().join(",");

  useEffect(() => {
    if (!serviceId) return;
    let cancelled = false;
    walkInSlotsAction(serviceId, optionKey ? optionKey.split(",") : [])
      .then((r) => {
        if (cancelled) return;
        setSlots(
          r.ok
            ? { status: "ready", today: r.today, days: r.days }
            : { status: "error", message: r.message },
        );
      })
      .catch(() => {
        if (!cancelled) {
          setSlots({
            status: "error",
            message: "โหลดเวลาว่างไม่สำเร็จ ตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [serviceId, optionKey, reload]);

  function chooseService(s: Service) {
    setServiceId(s.id);
    setOptionIds([]);
    setResourceId(s.resourceIds[0] ?? "");
    setSlots({ status: "loading" });
    setPicked(null);
    setProblem(null);
  }

  function toggleOption(o: Service["options"][number]) {
    setSlots({ status: "loading" });
    setPicked(null);
    setOptionIds((prev) => {
      if (prev.includes(o.id)) return prev.filter((id) => id !== o.id);
      if (o.kind === "VARIANT") {
        const others = service?.options.filter((x) => x.kind === "VARIANT").map((x) => x.id) ?? [];
        return [...prev.filter((id) => !others.includes(id)), o.id];
      }
      return [...prev, o.id];
    });
  }

  async function submit(startsAt: string, slotCount: number) {
    if (!service) return;
    setBusy(true);
    setProblem(null);
    setErrors({});
    try {
      const r = await createWalkInAction({
        serviceId: service.id,
        resourceId,
        optionIds,
        slots: slotCount,
        startsAt,
        customer: {
          name: contact.name,
          phone: contact.phone,
          email: contact.email,
          note: contact.note,
        },
      });
      if (r.ok) {
        router.push(`/admin/bookings/${r.bookingId}?done=created`);
        return;
      }
      if (r.code === "INVALID_INPUT") {
        const mapped = fieldErrors(r.issues);
        setErrors(mapped);
        // ข้อความอยู่ใต้ช่องแล้ว ไม่ต้องซ้ำในกล่องแจ้งเตือนด้านล่าง
        if (Object.keys(mapped).length > 0) return;
      }
      if (r.code === "SLOT_TAKEN" || r.code === "SLOT_UNAVAILABLE") {
        setPicked(null);
        setReload((n) => n + 1);
      }
      setProblem(r);
    } catch {
      setProblem({
        ok: false,
        code: "NETWORK",
        message: "เชื่อมต่อไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วกด “สร้างนัด” อีกครั้ง",
      });
    } finally {
      setBusy(false);
    }
  }

  const choice = picked?.choice;
  const priceSatang =
    service?.priceSatang == null
      ? null
      : service.priceSatang +
        service.options
          .filter((o) => optionIds.includes(o.id))
          .reduce((sum, o) => sum + o.priceDeltaSatang, 0);

  return (
    <form
      className="space-y-8"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (picked && choice) void submit(picked.start, choice.slots);
      }}
    >
      <fieldset className="space-y-2">
        <legend className={LEGEND}>1. เลือกบริการ</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {data.services.map((s) => (
            <label
              key={s.id}
              className={`${CHOICE} ${s.id === serviceId ? "border-brand bg-brand-tint" : "border-hairline bg-surface"}`}
            >
              <input
                type="radio"
                name={`${uid}-service`}
                value={s.id}
                checked={s.id === serviceId}
                onChange={() => chooseService(s)}
                className="size-5 shrink-0"
              />
              <span>
                <span className="block font-medium">{s.name}</span>
                <span className="text-ink-muted block text-sm">
                  {s.durationMin} นาที
                  {s.priceSatang === null ? "" : ` · ${formatBaht(s.priceSatang / 100)}`}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {service && service.options.length > 0 ? (
        <fieldset className="space-y-2">
          <legend className={LEGEND}>ตัวเลือกของบริการ (ถ้ามี)</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {service.options.map((o) => (
              <label
                key={o.id}
                className={`${CHOICE} ${optionIds.includes(o.id) ? "border-brand bg-brand-tint" : "border-hairline bg-surface"}`}
              >
                <input
                  type={o.kind === "VARIANT" ? "radio" : "checkbox"}
                  name={`${uid}-option-${o.kind}`}
                  checked={optionIds.includes(o.id)}
                  onChange={() => toggleOption(o)}
                  onClick={() => {
                    // radio กดซ้ำเพื่อยกเลิกการเลือก
                    if (o.kind === "VARIANT" && optionIds.includes(o.id)) toggleOption(o);
                  }}
                  className="size-5 shrink-0"
                />
                <span>
                  <span className="block font-medium">{o.label}</span>
                  <span className="text-ink-muted block text-sm">
                    {o.extraDurationMin > 0 ? `+${o.extraDurationMin} นาที` : "ไม่เพิ่มเวลา"}
                    {o.priceDeltaSatang !== 0 ? ` · +${formatBaht(o.priceDeltaSatang / 100)}` : ""}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      {service ? (
        <fieldset className="space-y-2">
          <legend className={LEGEND}>2. เลือก{data.resourceLabel}</legend>
          <div className="flex flex-wrap gap-2">
            {resources.map((r) => (
              <label
                key={r.id}
                className={`${CHOICE} w-auto ${r.id === resourceId ? "border-brand bg-brand-tint" : "border-hairline bg-surface"}`}
              >
                <input
                  type="radio"
                  name={`${uid}-resource`}
                  value={r.id}
                  checked={r.id === resourceId}
                  onChange={() => {
                    setResourceId(r.id);
                    setPicked(null);
                  }}
                  className="size-5 shrink-0"
                />
                {r.name}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      {service && resourceId ? (
        <section aria-labelledby={`${uid}-when`} className="space-y-3">
          <h2 id={`${uid}-when`} className={LEGEND}>
            3. เลือกวันและเวลา
          </h2>
          <p className="text-ink-muted">walk-in จองเวลาที่ใกล้ถึงได้ แต่ต้องอยู่ในเวลาทำการและไม่ชนนัดอื่น</p>
          {slots.status === "loading" || slots.status === "idle" ? (
            <p role="status">กำลังโหลดเวลาว่าง…</p>
          ) : slots.status === "error" ? (
            <p role="alert" className="text-danger">
              {slots.message}
            </p>
          ) : (
            <SlotPicker
              days={slots.days}
              today={slots.today}
              resourceId={resourceId}
              picked={picked}
              onPick={setPicked}
            />
          )}
          {picked && picked.choice && slots.status === "ready" ? (
            <ChoicePicker
              picked={picked}
              days={slots.days}
              resourceId={resourceId}
              onPick={setPicked}
            />
          ) : null}
        </section>
      ) : null}

      {picked ? (
        <section aria-labelledby={`${uid}-who`} className="space-y-3">
          <h2 id={`${uid}-who`} className={LEGEND}>
            4. ข้อมูลผู้จอง
          </h2>
          <ContactForm values={contact} errors={errors} onChange={setContact} />
        </section>
      ) : null}

      {problem ? (
        <div
          role="alert"
          className="border-warning bg-warning-tint rounded-card space-y-3 border p-4"
        >
          <p className="flex items-start gap-2 font-medium">
            <CircleAlert aria-hidden="true" size={20} className="text-warning mt-1 shrink-0" />
            <span>{problem.message}</span>
          </p>
          {problem.alternatives?.length ? (
            <ul data-testid="alternatives" className="space-y-2">
              {problem.alternatives.map((alt) => {
                const s = new Date(alt.startsAt);
                return (
                  <li key={alt.startsAt} className="min-h-hit-min">
                    {formatThaiDate(s)} {formatThaiTime(s)}
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      ) : null}

      {picked && choice ? (
        <div className="bg-surface border-hairline rounded-card space-y-3 border p-4">
          <p data-testid="walkin-summary">
            {service?.name} · {data.resourceLabel}{" "}
            {data.resources.find((r) => r.id === resourceId)?.name} ·{" "}
            {formatThaiDate(new Date(picked.start))} {formatThaiTime(new Date(picked.start))}–
            {formatThaiTime(new Date(choice.end))}
            {priceSatang === null ? "" : ` · ${formatBaht(priceSatang / 100)}`}
          </p>
          <button
            type="submit"
            disabled={busy}
            className="min-h-hit-min bg-brand text-on-brand rounded-button w-full px-5 font-semibold sm:w-auto"
          >
            {busy ? "กำลังสร้างนัด…" : "สร้างนัด"}
          </button>
        </div>
      ) : null}
    </form>
  );
}

/** บริการแบบจองต่อเนื่อง (MULTI_SLOT): เลือกจำนวนช่วงได้หลังเลือกเวลาเริ่ม */
function ChoicePicker({
  picked,
  days,
  resourceId,
  onPick,
}: {
  picked: PickedSlot;
  days: DayDTO[];
  resourceId: string;
  onPick: (p: PickedSlot) => void;
}) {
  const slot = days.flatMap((d) => d.slots).find((s) => s.start === picked.start);
  const choices = slot?.choices.filter((c) => c.resourceIds.includes(resourceId)) ?? [];
  if (choices.length < 2) return null;
  return (
    <fieldset className="space-y-2">
      <legend className="font-medium">ระยะเวลา</legend>
      <div className="flex flex-wrap gap-2">
        {choices.map((c) => {
          const minutes = Math.round(
            (new Date(c.end).getTime() - new Date(picked.start).getTime()) / 60_000,
          );
          const on = c.slots === picked.choice.slots;
          return (
            <label
              key={c.slots}
              className={`${CHOICE} w-auto ${on ? "border-brand bg-brand-tint" : "border-hairline bg-surface"}`}
            >
              <input
                type="radio"
                name="duration-choice"
                checked={on}
                onChange={() => onPick({ start: picked.start, choice: c })}
                className="size-5 shrink-0"
              />
              {minutes % 60 === 0 ? `${minutes / 60} ชั่วโมง` : `${minutes} นาที`}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
