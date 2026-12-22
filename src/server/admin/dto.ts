import type { DayAvailability } from "@/server/booking";

/** รูปแบบที่ส่งไปคอมโพเนนต์ฝั่ง client (เวลาเป็น ISO string) ตรงกับ DayDTO ของหน้าจองลูกค้า */
export interface DayDTO {
  date: string;
  slots: { start: string; choices: { slots: number; end: string; resourceIds: string[] }[] }[];
  open: { start: string; resourceIds: string[] }[];
}

export function toDayDTOs(days: readonly DayAvailability[]): DayDTO[] {
  return days.map((d) => ({
    date: d.date,
    slots: d.slots.map((s) => ({
      start: s.start.toISOString(),
      choices: s.choices.map((c) => ({
        slots: c.slots,
        end: c.end.toISOString(),
        resourceIds: c.resourceIds,
      })),
    })),
    open: d.open.map((o) => ({ start: o.start.toISOString(), resourceIds: o.resourceIds })),
  }));
}
