/** หมายเหตุของการจอง (Booking.customerNote) ยาวไม่เกิน 300 ตัวอักษร */
export const NOTE_MAX_LENGTH = 300;

/** นับเป็นตัวอักษร (code point) ให้ตรงกับ char_length ของ Postgres */
export function noteLength(text: string): number {
  return [...text].length;
}

export function normalizeNote(text: string | undefined | null): string | null {
  const t = text?.trim() ?? "";
  return t === "" ? null : t;
}

export function noteTooLongMessage(length: number): string {
  return `หมายเหตุยาวเกิน ${NOTE_MAX_LENGTH} ตัวอักษร (ตอนนี้ ${length} ตัวอักษร) กรุณาลดอีก ${length - NOTE_MAX_LENGTH} ตัวอักษรแล้วลองใหม่`;
}
