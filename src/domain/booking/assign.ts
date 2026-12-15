export interface AnyCandidate {
  id: string;
  sortOrder: number;
  /** จำนวนนัด PENDING/CONFIRMED ของ resource นี้ในวันนั้น */
  bookingsThatDay: number;
}

/**
 * ลำดับ resource ที่จะลอง insert เมื่อลูกค้าเลือก ANY (Spec §7 ด่านที่ 2 ข้อ 2):
 * นัดในวันนั้นน้อยก่อน ถ้าเท่ากันใช้ sortOrder ถ้ายังเท่ากันคงลำดับเดิม
 */
export function orderAnyCandidates(candidates: readonly AnyCandidate[]): string[] {
  return candidates
    .toSorted((a, b) => a.bookingsThatDay - b.bookingsThatDay || a.sortOrder - b.sortOrder)
    .map((c) => c.id);
}
