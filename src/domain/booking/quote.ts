import { totalPriceSatang } from "./price";

export interface QuoteService {
  durationMin: number;
  priceSatang: number | null;
  mode: "FIXED" | "MULTI_SLOT";
  /** MULTI_SLOT: ความยาวของแต่ละช่วงที่ต่อเพิ่ม (ไม่ตั้ง = durationMin) */
  slotStepMin?: number | null;
}

export interface QuoteOption {
  extraDurationMin: number;
  priceDeltaSatang: number;
}

export interface BookingQuote {
  durationMin: number;
  /** null = บริการนี้ไม่แสดงราคา */
  totalPriceSatang: number | null;
}

/**
 * ระยะเวลาและราคารวมของนัด (ใช้เก็บ snapshot ใน Booking และแสดงให้ลูกค้าเห็นก่อนยืนยัน)
 * - ระยะเวลา = durationMin + Σ extraDurationMin + (slots − 1) × slotStepMin (MULTI_SLOT)
 * - ราคา = totalPriceSatang(ราคาฐาน, ตัวเลือก) ต่อช่วง × จำนวนช่วง (คอร์ต 180 บาท/ชม. × 2 = 360 บาท)
 */
export function bookingQuote(
  service: QuoteService,
  options: readonly QuoteOption[],
  slots = 1,
): BookingQuote {
  if (!Number.isInteger(slots) || slots < 1) {
    throw new RangeError(`จำนวนช่วงต้องเป็นจำนวนเต็มตั้งแต่ 1 (ได้ ${slots})`);
  }
  if (service.mode === "FIXED" && slots !== 1) {
    throw new RangeError("บริการแบบ FIXED จองได้ช่วงเดียว");
  }
  const step = service.slotStepMin ?? service.durationMin;
  const base = options.reduce((sum, o) => sum + o.extraDurationMin, service.durationMin);
  const unit = totalPriceSatang(service.priceSatang, options);
  return {
    durationMin: base + (slots - 1) * step,
    totalPriceSatang: unit === null ? null : unit * slots,
  };
}
