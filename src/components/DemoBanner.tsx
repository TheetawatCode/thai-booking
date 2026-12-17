import { Info } from "lucide-react";

export const DEMO_BANNER_TEXT = "เว็บไซต์สาธิต · ข้อมูลทั้งหมดเป็นข้อมูลสมมติ";

/** แถบบนสุดของทุกหน้าของร้าน (CLAUDE.md กฎข้อ 6) */
export function DemoBanner() {
  return (
    <p
      role="note"
      className="bg-demo-banner text-ink flex items-center justify-center gap-1 px-4 py-2 text-center text-xs leading-5 font-medium"
    >
      <Info aria-hidden="true" size={16} className="shrink-0" />
      {DEMO_BANNER_TEXT}
    </p>
  );
}
