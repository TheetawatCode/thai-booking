import { initialsOf } from "@/domain/booking";

/** วงกลมอักษรย่อแทนรูปคน/คอร์ต (ไม่ใช้ภาพหน้าคนที่ AI สร้าง) */
export function Avatar({ name }: { name: string }) {
  return (
    <span
      aria-hidden="true"
      className="bg-brand-tint text-ink border-accent font-display flex size-12 shrink-0 items-center justify-center rounded-full border-2 text-xl"
    >
      {initialsOf(name)}
    </span>
  );
}
