"use client";

import { useEffect, useState } from "react";

/** รูปแบบข้อมูลจาก GET /api/availability (เวลาเป็น ISO string) */
export interface SlotChoiceDTO {
  slots: number;
  end: string;
  resourceIds: string[];
}
export interface SlotDTO {
  start: string;
  choices: SlotChoiceDTO[];
}
export interface DayDTO {
  date: string;
  slots: SlotDTO[];
  open: { start: string; resourceIds: string[] }[];
}
export interface AvailabilityDTO {
  timezone: string;
  today: string;
  days: DayDTO[];
}

export type AvailabilityState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; data: AvailabilityDTO };

/** จุดเริ่มที่ว่างสำหรับ resource ที่เลือก ("ANY" หรือไม่ได้เลือก = ทุก resource) */
export function slotsFor(day: DayDTO, resourceId: string): SlotDTO[] {
  if (!resourceId || resourceId === "ANY") return day.slots;
  return day.slots.flatMap((slot) => {
    const choices = slot.choices.filter((c) => c.resourceIds.includes(resourceId));
    return choices.length > 0 ? [{ start: slot.start, choices }] : [];
  });
}

/** ร้านปิดทั้งวัน (ไม่มีเวลาทำการหรือวันหยุด) ต่างจากเปิดแต่เต็ม: `open` ไม่นับนัดที่มีอยู่ */
export function isClosed(day: DayDTO, resourceId: string): boolean {
  if (!resourceId || resourceId === "ANY") return day.open.length === 0;
  return !day.open.some((o) => o.resourceIds.includes(resourceId));
}

export function hasSlots(day: DayDTO, resourceId: string): boolean {
  return slotsFor(day, resourceId).length > 0;
}

/**
 * โหลดเวลาว่าง 14 วันของบริการ (+ตัวเลือก) เปลี่ยนบริการ/ตัวเลือกแล้วโหลดใหม่เอง
 * `reload()` ใช้กับปุ่ม "ลองอีกครั้ง" และหลังจองชนกัน (SLOT_TAKEN)
 */
export function useAvailability(
  tenantSlug: string,
  serviceId: string,
  optionIds: readonly string[],
  enabled = true,
): { state: AvailabilityState; reload: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    data?: AvailabilityDTO;
    failed?: boolean;
  } | null>(null);

  const active = enabled && serviceId !== "";
  const options = optionIds.toSorted().join(",");
  const key = `${tenantSlug}|${serviceId}|${options}|${attempt}`;

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ tenant: tenantSlug, service: serviceId });
    if (options) params.set("options", options);
    fetch(`/api/availability?${params}`, { signal: controller.signal, cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
        return res.json() as Promise<AvailabilityDTO>;
      })
      .then((data) => setResult({ key, data }))
      .catch(() => {
        if (!controller.signal.aborted) setResult({ key, failed: true });
      });
    return () => controller.abort();
  }, [active, key, tenantSlug, serviceId, options]);

  let state: AvailabilityState = { status: "idle" };
  if (active) {
    if (result?.key !== key) state = { status: "loading" };
    else if (result.data) state = { status: "ready", data: result.data };
    else state = { status: "error" };
  }
  return { state, reload: () => setAttempt((n) => n + 1) };
}
