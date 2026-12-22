import { ButtonLink } from "@/components/Button";

/** นัดที่ไม่มีอยู่ หรือเป็นของร้านอื่น (แยกสองกรณีนี้ไม่ได้โดยตั้งใจ ไม่บอกว่ามีนัดนี้ในร้านอื่น) */
export default function BookingNotFound() {
  return (
    <main className="mx-auto w-full max-w-3xl space-y-4 px-5 py-8">
      <h1 className="font-display text-2xl font-semibold">ไม่พบนัดนี้ในร้านที่เลือก</h1>
      <p>ลิงก์อาจพิมพ์ผิด หรือนัดนี้เป็นของร้านอื่น ลองสลับร้านจากหน้าภาพรวม หรือเปิดนัดจากปฏิทิน</p>
      <ButtonLink href="/admin/calendar">กลับไปปฏิทิน</ButtonLink>
    </main>
  );
}
