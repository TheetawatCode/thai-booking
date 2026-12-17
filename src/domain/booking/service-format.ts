const BAHT = new Intl.NumberFormat("th-TH", { maximumFractionDigits: 0 });

/** ราคาหน้าร้าน: บาทเต็ม ไม่มีทศนิยม เช่น "1,200 บาท" */
export function formatBaht(baht: number): string {
  return `${BAHT.format(baht)} บาท`;
}

export interface ServiceFactsInput {
  durationMin: number;
  slotStepMin?: number | null;
  priceBaht: number | null;
  mode: "FIXED" | "MULTI_SLOT";
  maxSlots: number | null;
}

const rangeText = (from: number, to: number, unit: string) =>
  from === to ? `${from} ${unit}` : `${from}–${to} ${unit}`;

/** ข้อความระยะเวลาและราคาของบริการสำหรับการ์ดหน้าร้าน */
export function formatServiceFacts(s: ServiceFactsInput): {
  duration: string;
  price: string | null;
} {
  if (s.mode === "FIXED") {
    return {
      duration: `${s.durationMin} นาที`,
      price: s.priceBaht === null ? null : formatBaht(s.priceBaht),
    };
  }
  const step = s.slotStepMin ?? s.durationMin;
  const last = s.durationMin + ((s.maxSlots ?? 1) - 1) * step;
  const inHours = s.durationMin % 60 === 0 && last % 60 === 0;
  const duration =
    last === s.durationMin
      ? `${s.durationMin} นาที`
      : `จองต่อเนื่อง ${
          inHours
            ? rangeText(s.durationMin / 60, last / 60, "ชั่วโมง")
            : rangeText(s.durationMin, last, "นาที")
        }`;
  const unit = step === 60 ? "ชั่วโมง" : `${step} นาที`;
  return { duration, price: s.priceBaht === null ? null : `${formatBaht(s.priceBaht)} / ${unit}` };
}

/** อักษรย่อสำหรับวงกลมแทนรูปคน: เลขท้ายชื่อ (คอร์ต 3) หรือตัวอักษรแรกหลังคำนำหน้า "คุณ" */
export function initialsOf(name: string): string {
  const digits = /(\d+)$/.exec(name.trim());
  if (digits) return digits[1] as string;
  const first = [
    ...name
      .replace(/^คุณ/, "")
      .trim()
      .replace(/^[เแโใไ]+/, ""),
  ][0];
  return first === undefined ? "?" : first.toLocaleUpperCase("th-TH");
}

/**
 * ระยะเวลาของนัด: บริการแบบเช่าเป็นช่วง (คอร์ต) แสดงเป็นชั่วโมงเมื่อลงตัว เช่น "2 ชั่วโมง"
 * บริการอื่นแสดงเป็นนาที เช่น "120 นาที"
 */
export function formatDuration(minutes: number, preferHours = false): string {
  if (preferHours && minutes >= 60 && minutes % 60 === 0) return `${minutes / 60} ชั่วโมง`;
  return `${minutes} นาที`;
}
