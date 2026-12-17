import type { Metadata } from "next";
import Link from "next/link";

import { DemoBanner } from "@/components/DemoBanner";
import { StatusBadge } from "@/components/StatusBadge";
import { BOOKING_STATUSES } from "@/domain/booking";

export const metadata: Metadata = {
  title: "เกี่ยวกับโปรเจกต์ · thai-booking",
  description: "thai-booking เป็นงาน Portfolio ระบบจองคิวออนไลน์แบบหลายร้าน ข้อมูลทั้งหมดเป็นข้อมูลสมมติ",
};

export default function AboutPage() {
  return (
    <>
      <DemoBanner />
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-8">
        <h1 className="text-3xl font-semibold">เกี่ยวกับโปรเจกต์</h1>
        <p className="mt-3">
          thai-booking เป็นงาน Portfolio ของธีตวัฒน์ (Full-stack Developer) ระบบจองคิวออนไลน์แบบหลายร้าน
          ที่แต่ละร้านมีธีม บริการ และกฎการจองของตัวเอง สร้างขึ้นเพื่อแสดงตรรกะเวลา การกันจองซ้อนระดับฐานข้อมูล
          และการแจ้งเตือนตามเวลา พร้อมเทสต์ครบทั้ง unit, integration และ E2E
        </p>

        <h2 className="mt-8 mb-2 text-xl font-semibold">ข้อมูลทั้งหมดเป็นข้อมูลสมมติ</h2>
        <p>
          ร้าน ผู้ให้บริการ ลูกค้า เบอร์โทร และอีเมลในระบบนี้ไม่มีอยู่จริง
          กรุณาอย่ากรอกข้อมูลส่วนตัวจริงของคุณลงในเว็บไซต์สาธิตนี้
        </p>

        <h2 className="mt-8 mb-2 text-xl font-semibold">สถานะของนัดที่ใช้ในระบบ</h2>
        <p className="mb-3">ทุกสถานะมีไอคอนและคำกำกับเสมอ ไม่ใช้สีอย่างเดียว</p>
        <ul className="flex flex-wrap gap-2">
          {BOOKING_STATUSES.map((status) => (
            <li key={status}>
              <StatusBadge status={status} />
            </li>
          ))}
        </ul>

        <p className="mt-8">
          <Link href="/" className="text-ink underline">
            กลับไปเลือกร้านตัวอย่าง
          </Link>
          {" · "}
          <a href="https://github.com/TheetawatCode/thai-booking" className="text-ink underline">
            ซอร์สโค้ดบน GitHub
          </a>
        </p>
      </main>
    </>
  );
}
