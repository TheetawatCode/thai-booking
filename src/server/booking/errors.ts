/** SQLSTATE ของ exclusion constraint violation (booking_no_overlap) */
export const EXCLUSION_VIOLATION = "23P01";
/** SQLSTATE ของ deadlock */
export const DEADLOCK_DETECTED = "40P01";

/**
 * error นี้มี SQLSTATE `code` หรือไม่
 * Prisma + driver adapter ห่อ error ของ pg ไว้หลายชั้น จึงไล่หาใน code/originalCode/cause/meta
 */
export function hasSqlState(error: unknown, code: string): boolean {
  const seen = new Set<unknown>();
  const visit = (value: unknown, depth: number): boolean => {
    if (value === null || typeof value !== "object" || depth > 6 || seen.has(value)) return false;
    seen.add(value);
    const record = value as Record<string, unknown>;
    if (record["code"] === code || record["originalCode"] === code) return true;
    return ["cause", "meta", "driverAdapterError"].some((key) => visit(record[key], depth + 1));
  };
  return visit(error, 0);
}

export function isExclusionViolation(error: unknown): boolean {
  return hasSqlState(error, EXCLUSION_VIOLATION);
}

/**
 * insert/update ที่ชนกันพร้อมกันใน gist exclusion constraint อาจได้ deadlock แทน 23P01
 * (ต่างฝ่ายต่างเห็น tuple ที่ยังไม่ commit ของอีกฝ่ายแล้วรอกัน) Postgres ยกเลิกแค่ฝ่ายเดียว
 * ฝ่ายที่ถูกยกเลิกจึงลองใหม่ได้อย่างปลอดภัย และรอบใหม่จะได้ผลจริงคือสำเร็จหรือ 23P01
 */
export function isDeadlock(error: unknown): boolean {
  return hasSqlState(error, DEADLOCK_DETECTED);
}
