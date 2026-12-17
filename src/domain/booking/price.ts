function assertSatang(value: number, name: string): void {
  if (!Number.isInteger(value)) {
    throw new RangeError(`${name} ต้องเป็นจำนวนเต็มสตางค์ (ได้ ${value})`);
  }
}

/**
 * ราคารวมเป็นสตางค์ = ราคาฐาน + Σ priceDeltaSatang ของตัวเลือกที่เลือก
 * VARIANT คือส่วนต่างจากราคาฐาน ADDON คือราคาที่บวกเพิ่ม ทั้งสองบวกเข้าราคาฐานเหมือนกัน
 * ราคาฐาน null = บริการนี้ไม่แสดงราคา ได้ null
 */
export function totalPriceSatang(
  baseSatang: number | null,
  options: readonly { priceDeltaSatang: number }[],
): number | null {
  if (baseSatang === null) return null;
  assertSatang(baseSatang, "ราคาฐาน");
  const total = options.reduce((sum, o) => {
    assertSatang(o.priceDeltaSatang, "priceDeltaSatang");
    return sum + o.priceDeltaSatang;
  }, baseSatang);
  if (total < 0) throw new RangeError(`ราคารวมต้องไม่ต่ำกว่า 0 (ได้ ${total} สตางค์)`);
  return total;
}

/** ระยะเวลา (นาที) และราคา (บาท) ของบริการเมื่อเลือกตัวเลือกเดียว เช่น ไซส์ M */
export function optionSummary(
  service: { durationMin: number; priceSatang: number | null },
  option: { extraDurationMin: number; priceDeltaSatang: number },
): { durationMin: number; priceBaht: number | null } {
  const total = totalPriceSatang(service.priceSatang, [option]);
  return {
    durationMin: service.durationMin + option.extraDurationMin,
    priceBaht: total === null ? null : Math.round(total / 100),
  };
}
