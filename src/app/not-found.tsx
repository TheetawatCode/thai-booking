import { ButtonLink } from "@/components/Button";
import { DemoBanner } from "@/components/DemoBanner";

export default function NotFound() {
  return (
    <>
      <DemoBanner />
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-8">
        <h1 className="text-3xl font-semibold">ไม่พบร้านนี้</h1>
        <p className="mt-3 mb-6">
          ลิงก์อาจพิมพ์ผิด หรือร้านนี้ยังไม่เปิดให้บริการในเว็บไซต์สาธิต ลองเลือกจากรายการร้านตัวอย่างอีกครั้ง
        </p>
        <ButtonLink href="/">กลับไปเลือกร้าน</ButtonLink>
      </main>
    </>
  );
}
