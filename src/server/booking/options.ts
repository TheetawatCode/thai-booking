import type { SlotOption } from "@/domain/time";

import type { Failure } from "./types";

interface OptionRow extends SlotOption {
  id: string;
  label: string;
  priceDeltaSatang: number;
}

function invalid(message: string): Extract<Failure, { code: "INVALID_INPUT" }> {
  return { ok: false, code: "INVALID_INPUT", issues: [{ path: "optionIds", message }] };
}

/** ตัวเลือกที่ขอต้องเป็นของบริการนี้ และ VARIANT (ขนาด/แบบ) เลือกได้ตัวเดียว */
export function pickOptions<T extends OptionRow>(
  all: readonly T[],
  optionIds: readonly string[],
): { ok: true; items: T[] } | Extract<Failure, { code: "INVALID_INPUT" }> {
  const items: T[] = [];
  for (const id of new Set(optionIds)) {
    const option = all.find((o) => o.id === id);
    if (!option) return invalid("ตัวเลือกบางรายการไม่มีในบริการนี้ กรุณาเลือกใหม่");
    items.push(option);
  }
  if (items.filter((o) => o.kind === "VARIANT").length > 1) {
    return invalid("เลือกขนาด/แบบได้เพียงหนึ่งรายการ");
  }
  return { ok: true, items };
}
